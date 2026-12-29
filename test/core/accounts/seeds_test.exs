defmodule Core.Accounts.SeedsTest do
  # O seed faz upsert dos papéis de sistema, que todos os outros testes usam:
  # roda fora do paralelismo para não disputar locks com eles.
  use Core.DataCase, async: false

  alias Core.Accounts

  test "o seed é idempotente e mantém os papéis de sistema" do
    first = Accounts.Seeds.run()
    second = Accounts.Seeds.run()

    assert Map.keys(first) |> Enum.sort() ==
             ~w(merchant_admin merchant_developer merchant_viewer platform_admin platform_operator)

    for {key, role} <- first, do: assert(second[key].id == role.id)
    assert Enum.all?(Map.values(first), & &1.system?)
  end
end
