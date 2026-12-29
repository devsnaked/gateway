defmodule Core.Providers do
  @moduledoc """
  Provedores de pagamento: contas configuradas, rotas por cliente e acesso aos
  adapters. O resto do gateway chama provedores só por aqui
  (`config/1` + `adapter/1`) e escolhe provedor com `Core.Providers.Router`.
  """
  use Ash.Domain,
    otp_app: :gateway

  alias Core.Providers.{Adapters, Provider}

  resources do
    resource Core.Providers.Provider do
      define :list_providers, action: :read
      define :get_provider, action: :read, get_by: [:id]
      define :create_provider, action: :create
      define :update_provider, action: :update
    end

    resource Core.Providers.MerchantProvider do
      define :list_merchant_providers, action: :read
      define :create_merchant_provider, action: :create
      define :update_merchant_provider, action: :update
      define :destroy_merchant_provider, action: :destroy
    end
  end

  @doc "Módulo adapter do provedor."
  @spec adapter(Provider.t()) :: module()
  def adapter(%Provider{kind: kind}), do: Adapters.fetch!(kind)

  @doc "Configuração para o adapter, com as credenciais decifradas (uso interno)."
  @spec config(Provider.t()) :: Core.Providers.Adapter.config()
  def config(%Provider{} = provider) do
    provider = Ash.load!(provider, :credentials, authorize?: false)

    %{
      provider_id: provider.id,
      environment: provider.environment,
      credentials: provider.credentials || %{}
    }
  end

  @doc """
  Testa a conexão consultando o saldo e registra o resultado no provedor.
  O ator precisa de `providers.manage`.
  """
  @spec check_connection(Provider.t(), term()) ::
          {:ok, Core.Providers.Adapter.balance()} | {:error, term()}
  def check_connection(%Provider{} = provider, actor) do
    result = adapter(provider).balance(config(provider))

    error =
      case result do
        {:ok, _} -> nil
        {:error, error} -> Exception.message(error)
      end

    with {:ok, _} <-
           provider
           |> Ash.Changeset.for_update(:record_check, %{last_check_error: error}, actor: actor)
           |> Ash.update() do
      result
    end
  end

  @doc """
  Campos da conta para exibição: valores dos campos não secretos e só
  `set?` para os secretos.
  """
  @spec credential_summary(Provider.t()) :: [map()]
  def credential_summary(%Provider{} = provider) do
    credentials = config(provider).credentials

    for field <- adapter(provider).fields() do
      value = credentials[field.key]

      %{
        key: field.key,
        secret?: field.secret?,
        required?: field.required?,
        set?: not (is_nil(value) or value == ""),
        value: if(field.secret?, do: nil, else: value)
      }
    end
  end
end
