defmodule Core.Providers.Changes.MergeCredentials do
  @moduledoc """
  Prepara as credenciais antes do AshCloak cifrá-las:

    * só aceita os campos declarados pelo adapter (`fields/0`), como strings;
    * campos vazios ou ausentes mantêm o valor salvo (a tela nunca reenvia segredos);
    * ao final, todos os campos obrigatórios precisam ter valor.
  """
  use Ash.Resource.Change

  @impl true
  def change(changeset, _opts, _context) do
    kind = Ash.Changeset.get_attribute(changeset, :kind)

    if kind in Core.Providers.Adapters.kinds() do
      fields = Core.Providers.Adapters.fetch!(kind).fields()
      merged = Map.merge(current(changeset), incoming(changeset, fields))

      case Enum.filter(fields, &(&1.required? and blank?(merged[&1.key]))) do
        [] ->
          Ash.Changeset.force_set_argument(changeset, :credentials, merged)

        missing ->
          Ash.Changeset.add_error(changeset,
            field: :credentials,
            message: "missing required fields: %{fields}",
            fields: Enum.map_join(missing, ", ", & &1.key)
          )
      end
    else
      changeset
    end
  end

  defp current(%{action_type: :create}), do: %{}

  defp current(changeset) do
    changeset.data
    |> Ash.load!(:credentials, authorize?: false)
    |> Map.get(:credentials)
    |> Kernel.||(%{})
  end

  defp incoming(changeset, fields) do
    given = Ash.Changeset.get_argument(changeset, :credentials) || %{}
    keys = Enum.map(fields, & &1.key)

    for {key, value} <- given,
        key = to_string(key),
        key in keys,
        value = to_string(value) |> String.trim(),
        value != "",
        into: %{},
        do: {key, value}
  end

  defp blank?(value), do: is_nil(value) or value == ""
end
