defmodule Web.ProviderWebhookControllerTest do
  use Web.ConnCase, async: true

  alias Core.Payments
  alias Core.Payments.Charge
  alias Core.ProviderStub
  alias Core.Webhooks.InboundEvent

  @signature :crypto.hash(:sha256, "whsec_provedor") |> Base.encode16(case: :lower)

  setup do
    merchant = merchant_fixture()
    provider = provider_fixture()
    route_fixture(merchant, provider, :pix_in)

    {:ok, key} =
      Core.Merchants.ApiKeys.authenticate(api_key_fixture(merchant).__metadata__.secret)

    ProviderStub.stub(fn "POST", "/v3/cashin/qrcode/dynamic/cob/" <> txid, _ ->
      ProviderStub.qrcode(txid)
    end)

    {:ok, charge} = Payments.create_charge(%{amount_cents: 1990}, actor: key)

    %{provider: provider, charge: charge}
  end

  defp pix_in(charge, overrides \\ %{}) do
    Map.merge(
      %{
        "pixId" => 223_344,
        "endToEndId" => "E00000000202610261500abcdef112233",
        "status" => "paid",
        "amount" => charge.amount_cents,
        "payer" => %{"name" => "João Souza", "document" => "98765432100", "ispb" => "00000000"},
        "external_id" => charge.txid,
        "type" => "Qrcode",
        "method" => "cashin",
        "eventType" => "PIX_IN",
        "transaction_date" => "2026-10-26T15:00:00"
      },
      overrides
    )
  end

  defp post_webhook(conn, provider_id, payload, signature \\ @signature) do
    conn
    |> put_req_header("content-type", "application/json")
    |> put_req_header("x-signature", signature)
    |> post("/webhooks/providers/#{provider_id}", Jason.encode!(payload))
  end

  defp events, do: Ash.read!(InboundEvent, authorize?: false)

  test "assinatura inválida é recusada e nada é gravado", %{
    conn: conn,
    provider: provider,
    charge: charge
  } do
    conn = post_webhook(conn, provider.id, pix_in(charge), "assinatura-errada")

    assert json_response(conn, 401) == %{"error" => "invalid_signature"}
    assert events() == []
  end

  test "provedor desconhecido responde 404", %{conn: conn, charge: charge} do
    assert conn |> post_webhook(Ecto.UUID.generate(), pix_in(charge)) |> json_response(404)
    assert build_conn() |> post_webhook("nao-e-uuid", pix_in(charge)) |> json_response(404)
  end

  test "Pix recebido marca a cobrança como paga de forma assíncrona e idempotente",
       %{conn: conn, provider: provider, charge: charge} do
    assert conn |> post_webhook(provider.id, pix_in(charge)) |> json_response(200) == %{
             "received" => true
           }

    assert build_conn() |> post_webhook(provider.id, pix_in(charge)) |> json_response(200)

    assert [%{status: :pending, event_type: :charge_paid}] = events()
    assert Ash.get!(Charge, charge.id, authorize?: false).status == :pending

    AshOban.Test.schedule_and_run_triggers({InboundEvent, :process})

    paid = Ash.get!(Charge, charge.id, authorize?: false)
    assert paid.status == :paid
    assert paid.paid_amount_cents == 1990
    assert paid.end_to_end_id == "E00000000202610261500abcdef112233"
    assert paid.payer_info["name"] == "João Souza"

    assert [%{status: :processed, result: "pending -> paid"}] = events()
  end

  test "evento de um provedor não altera cobrança de outro", %{conn: conn, charge: charge} do
    other = provider_fixture()

    assert conn |> post_webhook(other.id, pix_in(charge)) |> json_response(200)
    AshOban.Test.schedule_and_run_triggers({InboundEvent, :process})

    assert Ash.get!(Charge, charge.id, authorize?: false).status == :pending
    assert [%{status: :ignored, result: "charge not found"}] = events()
  end

  test "eventos que o gateway não trata ficam como ignorados", %{conn: conn, provider: provider} do
    ted = %{"tedId" => 1, "status" => "paid", "amount" => 100, "eventType" => "TED_IN"}

    assert conn |> post_webhook(provider.id, ted) |> json_response(200)
    AshOban.Test.schedule_and_run_triggers({InboundEvent, :process})

    assert [%{status: :ignored, event_type: :ignored}] = events()
  end
end
