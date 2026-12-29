defmodule Core.Payments.Changes.RouteProvider do
  @moduledoc "Escolhe o provedor da operação pelo cliente, método e modo (`Core.Providers.Router`)."
  use Ash.Resource.Change

  @impl true
  def change(changeset, opts, _context) do
    method = Keyword.fetch!(opts, :method)

    Ash.Changeset.before_action(changeset, fn changeset ->
      merchant_id = Ash.Changeset.get_attribute(changeset, :merchant_id)
      mode = Ash.Changeset.get_attribute(changeset, :mode)

      case merchant_id && Core.Providers.Router.route(merchant_id, method, mode) do
        {:ok, provider} ->
          Ash.Changeset.force_change_attribute(changeset, :provider_id, provider.id)

        _ ->
          Ash.Changeset.add_error(changeset,
            field: :base,
            message: "no provider available for this operation"
          )
      end
    end)
  end
end
