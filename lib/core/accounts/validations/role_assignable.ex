defmodule Core.Accounts.Validations.RoleAssignable do
  @moduledoc """
  Impede escalonamento de privilégio ao atribuir papéis:

    * o papel precisa existir;
    * o ator só atribui papéis cujas permissões ele mesmo tem;
    * ator de cliente só atribui papéis de escopo `:merchant`.

  Sem ator (seed, tarefas internas) a validação só confere a existência.
  """
  use Ash.Resource.Validation

  @impl true
  def validate(changeset, _opts, context) do
    if changeset.action_type == :create or Ash.Changeset.changing_attribute?(changeset, :role_id) do
      check(Ash.Changeset.get_attribute(changeset, :role_id), context.actor)
    else
      :ok
    end
  end

  defp check(nil, _actor), do: :ok

  defp check(role_id, actor) do
    case Ash.get(Core.Accounts.Role, role_id, authorize?: false, error?: false) do
      {:ok, nil} ->
        {:error, field: :role_id, message: "role not found"}

      {:ok, role} ->
        check_actor(role, actor)

      {:error, _} ->
        {:error, field: :role_id, message: "role not found"}
    end
  end

  defp check_actor(_role, nil), do: :ok

  defp check_actor(role, actor) do
    cond do
      Core.Authz.scope(actor) == :merchant and role.scope != :merchant ->
        {:error, field: :role_id, message: "role not available for this user"}

      role.permissions -- Core.Authz.permissions(actor) != [] ->
        {:error, field: :role_id, message: "the role has permissions you do not have"}

      true ->
        :ok
    end
  end
end
