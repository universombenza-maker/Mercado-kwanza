# Mercado Kwanza

Marketplace mobile-first para Angola — Comprar • Vender • Conectar.

## Tecnologias
- React + Vite
- Supabase Auth, Postgres e Storage

## Preparação local
1. Instalar Node.js 20.19+ ou 22.12+.
2. Executar `npm install`.
3. Copiar `.env.example` para `.env.local`.
4. Preencher `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` com a URL e a chave publishable do projecto Supabase.
5. Executar `npm run dev`.

Nunca colocar a chave `service_role` nem uma chave secreta no frontend.

## Estado actual
A estrutura inicial do frontend está criada. A autenticação por email e a leitura dos anúncios activos estão ligadas ao Supabase. A publicação de anúncios, upload de fotografias, carteira, pagamentos e administração ainda precisam de implementação e testes.
