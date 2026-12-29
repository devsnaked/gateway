ExUnit.start()

# Papéis de sistema gravados fora do sandbox, uma vez, antes dos testes
# (evita upserts concorrentes entre testes assíncronos).
Core.Accounts.Seeds.run()

Ecto.Adapters.SQL.Sandbox.mode(Core.Repo, :manual)
