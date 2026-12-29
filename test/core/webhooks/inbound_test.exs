defmodule Core.Webhooks.InboundTest do
  use Core.DataCase, async: true

  alias Core.Payments
  alias Core.Payments.Payout
  alias Core.ProviderStub
  alias Core.Providers.Event
  alias Core.Webhooks.{Inbound, InboundEvent}

  setup do
    merchant = merchant_fixture()
    provider = provider_fixture()
    route_fixture(merchant, provider, :pix_out)

    {:ok, key} =
      Core.Merchants.ApiKeys.authenticate(api_key_fixture(merchant).__metadata__.secret)

    ProviderStub.stub(fn
      "POST", "/v3/payment-intent/pix/key", _ ->
        ProviderStub.intent("PENDING", %{"id" => "intent-9"})

      "PUT", _, _ ->
        ProviderStub.intent("processing", %{"id" => "intent-9"})
    end)

    {:ok, payout} =
      Payments.create_payout(%{amount_cents: 500, key_type: :evp, key: Ecto.UUID.generate()},
        actor: key
      )

    AshOban.Test.schedule_and_run_triggers({Payout, :confirm})

    %{provider: provider, payout: payout}
  end

  defp deliver(provider, type, reference, extra \\ %{}) do
    event =
      struct!(
        Event,
        Map.merge(
          %{
            type: type,
            dedup_key: "#{System.unique_integer()}:x",
            reference: reference,
            raw: %{}
          },
          extra
        )
      )

    Inbound.receive(provider, event)
    AshOban.Test.schedule_and_run_triggers({InboundEvent, :process})
  end

  defp status(payout), do: Ash.get!(Payout, payout.id, authorize?: false).status

  test "conclusão pelo nosso id (external_id)", %{provider: provider, payout: payout} do
    deliver(provider, :payout_completed, %{external_id: payout.id, end_to_end_id: "E77"})

    reloaded = Ash.get!(Payout, payout.id, authorize?: false)
    assert reloaded.status == :completed
    assert reloaded.end_to_end_id == "E77"
  end

  test "falha pela referência da intenção (webhook v1 manda o id da intenção)", %{
    provider: provider,
    payout: payout
  } do
    deliver(provider, :payout_failed, %{external_id: "intent-9"}, %{
      error_code: "AC03",
      error_message: "Conta inválida"
    })

    reloaded = Ash.get!(Payout, payout.id, authorize?: false)
    assert reloaded.status == :failed
    assert reloaded.failure_code == "AC03"
  end

  test "falha depois de concluído é ignorada (fora de ordem)", %{
    provider: provider,
    payout: payout
  } do
    deliver(provider, :payout_completed, %{external_id: payout.id})
    deliver(provider, :payout_failed, %{external_id: payout.id})

    assert status(payout) == :completed

    results =
      InboundEvent |> Ash.read!(authorize?: false) |> Enum.map(&{&1.event_type, &1.status})

    assert {:payout_failed, :ignored} in results
  end

  test "devolução pelo recebedor marca returned", %{provider: provider, payout: payout} do
    deliver(provider, :payout_completed, %{external_id: payout.id})
    deliver(provider, :payout_refunded, %{external_id: payout.id})

    assert status(payout) == :returned
  end
end
