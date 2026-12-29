defmodule Core.Fixtures do
  @moduledoc "Dados de teste. Tudo criado sem autorização (setup), nunca pelo caminho testado."

  alias Core.Accounts

  @password "senha-segura-123"

  def password, do: @password

  @doc "Papéis de sistema (gravados pelo test_helper), indexados pela chave."
  def system_roles do
    Accounts.list_roles!(authorize?: false)
    |> Enum.filter(& &1.system?)
    |> Map.new(&{&1.key, &1})
  end

  def role(key) when is_binary(key), do: Map.fetch!(system_roles(), key)

  def custom_role(scope, permissions, attrs \\ %{}) do
    Accounts.create_role!(
      Map.merge(
        %{
          name: "Papel #{System.unique_integer([:positive])}",
          scope: scope,
          permissions: permissions
        },
        attrs
      ),
      authorize?: false
    )
  end

  @doc """
  Usuário com o papel (chave de sistema ou %Role{}), já com papel e cliente
  carregados. Papel de cliente sem `merchant_id` ganha um cliente novo.
  """
  def user_fixture(role \\ "platform_admin", attrs \\ %{}) do
    role = if is_binary(role), do: role(role), else: role
    n = System.unique_integer([:positive])

    attrs =
      if role.scope == :merchant and not Map.has_key?(attrs, :merchant_id),
        do: Map.put(attrs, :merchant_id, merchant_fixture().id),
        else: attrs

    %{name: "Usuário #{n}", email: "user#{n}@example.com", password: @password, role_id: role.id}
    |> Map.merge(attrs)
    |> Accounts.create_user!(authorize?: false)
    |> Accounts.load_actor!()
  end

  @doc "CNPJ válido e único."
  def cnpj do
    base =
      System.unique_integer([:positive])
      |> rem(100_000_000)
      |> Integer.to_string()
      |> String.pad_leading(8, "0")
      |> Kernel.<>("0001")
      |> String.graphemes()
      |> Enum.map(&String.to_integer/1)

    d1 = cnpj_digit(base, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
    d2 = cnpj_digit(base ++ [d1], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
    Enum.join(base ++ [d1, d2])
  end

  defp cnpj_digit(digits, weights) do
    rest =
      digits |> Enum.zip(weights) |> Enum.map(fn {d, w} -> d * w end) |> Enum.sum() |> rem(11)

    if rest < 2, do: 0, else: 11 - rest
  end

  def merchant_fixture(attrs \\ %{}) do
    n = System.unique_integer([:positive])

    %{name: "Loja #{n}", document: cnpj(), email: "loja#{n}@example.com"}
    |> Map.merge(attrs)
    |> Core.Merchants.create_merchant!(authorize?: false)
  end

  @doc "Chave de API (com `__metadata__.secret`) já carregada como ator."
  def api_key_fixture(merchant, attrs \\ %{}) do
    %{
      name: "Chave",
      mode: :test,
      permissions: Core.Authz.api_key_permissions(),
      merchant_id: merchant.id
    }
    |> Map.merge(attrs)
    |> Core.Merchants.create_api_key!(authorize?: false)
    |> then(&%{&1 | merchant: merchant})
  end

  def webhook_endpoint_fixture(merchant, attrs \\ %{}) do
    %{url: "https://cliente.example.com/hooks", events: ["charge.paid"], merchant_id: merchant.id}
    |> Map.merge(attrs)
    |> Core.Webhooks.create_webhook_endpoint!(authorize?: false)
  end

  @doc "Credenciais válidas de uma conta BrasilCash de teste."
  def brasil_cash_credentials do
    %{
      "client_id" => "cid",
      "client_secret" => "csecret",
      "username" => "api-user",
      "password" => "api-pass",
      "webhook_secret" => "whsec_provedor",
      "pix_key" => "11222333000181"
    }
  end

  def provider_fixture(attrs \\ %{}) do
    %{
      name: "BrasilCash #{System.unique_integer([:positive])}",
      kind: :brasil_cash,
      environment: :sandbox,
      credentials: brasil_cash_credentials()
    }
    |> Map.merge(attrs)
    |> Core.Providers.create_provider!(authorize?: false)
  end

  def route_fixture(merchant, provider, method, attrs \\ %{}) do
    %{merchant_id: merchant.id, provider_id: provider.id, method: method}
    |> Map.merge(attrs)
    |> Core.Providers.create_merchant_provider!(authorize?: false)
  end
end
