defmodule Core.Providers.RouterTest do
  use Core.DataCase, async: true

  alias Core.Providers
  alias Core.Providers.Router

  setup do
    %{merchant: merchant_fixture()}
  end

  test "ordena por prioridade e filtra pelo método", %{merchant: merchant} do
    second = provider_fixture()
    first = provider_fixture()
    payout_only = provider_fixture()

    route_fixture(merchant, second, :pix_in, %{priority: 2})
    route_fixture(merchant, first, :pix_in, %{priority: 1})
    route_fixture(merchant, payout_only, :pix_out)

    assert Router.candidates(merchant.id, :pix_in, :test) |> Enum.map(& &1.id) == [
             first.id,
             second.id
           ]

    assert {:ok, %{id: id}} = Router.route(merchant.id, :pix_out, :test)
    assert id == payout_only.id
  end

  test "modo live usa produção e modo test usa sandbox", %{merchant: merchant} do
    sandbox = provider_fixture(%{environment: :sandbox})
    production = provider_fixture(%{environment: :production})
    route_fixture(merchant, sandbox, :pix_in)
    route_fixture(merchant, production, :pix_in)

    assert {:ok, %{id: s}} = Router.route(merchant.id, :pix_in, :test)
    assert {:ok, %{id: p}} = Router.route(merchant.id, :pix_in, :live)
    assert {s, p} == {sandbox.id, production.id}
  end

  test "rota inativa ou provedor inativo ficam de fora", %{merchant: merchant} do
    inactive_route = provider_fixture()
    inactive_provider = provider_fixture(%{active: false})
    route_fixture(merchant, inactive_route, :pix_in, %{active: false})
    route_fixture(merchant, inactive_provider, :pix_in)

    assert Router.route(merchant.id, :pix_in, :test) == {:error, :no_provider}
  end

  test "rotas de outro cliente não valem", %{merchant: merchant} do
    route_fixture(merchant_fixture(), provider_fixture(), :pix_in)
    assert Router.route(merchant.id, :pix_in, :test) == {:error, :no_provider}
  end

  test "rota duplicada é recusada e só routing.manage cria rotas", %{merchant: merchant} do
    provider = provider_fixture()
    admin = user_fixture("platform_admin")
    operator = user_fixture("platform_operator")

    assert {:ok, _} =
             Providers.create_merchant_provider(
               %{merchant_id: merchant.id, provider_id: provider.id, method: :pix_in},
               actor: admin
             )

    assert {:error, _} =
             Providers.create_merchant_provider(
               %{merchant_id: merchant.id, provider_id: provider.id, method: :pix_in},
               actor: admin
             )

    assert {:error, %Ash.Error.Forbidden{}} =
             Providers.create_merchant_provider(
               %{merchant_id: merchant.id, provider_id: provider.id, method: :pix_out},
               actor: operator
             )
  end
end
