# Dados obrigatórios (papéis de sistema) e admin inicial de desenvolvimento.
#
#     mix run priv/repo/seeds.exs
#
# O admin só é criado quando não existe nenhum usuário. Em dev o padrão é
# admin@gateway.local / admin12345 (sobrescreva com ADMIN_EMAIL/ADMIN_PASSWORD).
Core.Accounts.Seeds.run(
  admin_email: System.get_env("ADMIN_EMAIL", "admin@gateway.local"),
  admin_password: System.get_env("ADMIN_PASSWORD", "admin12345")
)
