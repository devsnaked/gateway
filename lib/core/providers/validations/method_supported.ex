defmodule Core.Providers.Validations.MethodSupported do
  @moduledoc "O provedor da rota suporta o método (`methods/0` do adapter)."
  use Ash.Resource.Validation

  @impl true
  def validate(changeset, _opts, _context) do
    method = Ash.Changeset.get_attribute(changeset, :method)
    provider_id = Ash.Changeset.get_attribute(changeset, :provider_id)

    with true <- not is_nil(method) and not is_nil(provider_id),
         {:ok, %{kind: kind}} <-
           Ash.get(Core.Providers.Provider, provider_id, authorize?: false, error?: false) do
      if method in Core.Providers.Adapters.fetch!(kind).methods(),
        do: :ok,
        else: {:error, field: :method, message: "not supported by this provider"}
    else
      _ -> :ok
    end
  end
end
