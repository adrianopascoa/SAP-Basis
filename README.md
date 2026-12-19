# SAP Basis — Central Operacional

Aplicação web (PWA) desenvolvida para agilizar e padronizar a rotina operacional de equipes **SAP Basis**, reunindo em um só lugar o **BasisNote**, geração de logs **ARM (GRC AC)**, **BRM (Manutenção de Função)**, **Logs Gerais**, **Extrator SU53**, **Monitoramento GRC**, **Links Importantes** e **Histórico de Logs**.

> A aplicação suporta **autenticação e sincronização em nuvem via Supabase** (configurada por variáveis de ambiente) e também opera com **fallback local no navegador** (`localStorage` / `IndexedDB`) quando o Supabase não está configurado.

---

## Principais Funcionalidades

### BasisNote (Cadernos e Anotações)
- Organização em **cadernos, seções e páginas** com editor de texto rico, tabelas, imagens, anexos, blocos livres e listas de tarefas.
- **Lembretes com alertas**, histórico de versões da página, lixeira com retenção de 30 dias, seções protegidas por senha (PBKDF2-SHA256) e revisão ortográfica offline em PT-BR.
- Exportação e importação em múltiplos formatos (`.json`, `.pdf`, `.docx`, `.one`, `.onepkg`, `.xps`).
- Sincronização opcional na nuvem via **Supabase** (`basisnote_workspaces`) com Row Level Security (RLS).

### ARM — Solicitação de Acesso (SAP GRC AC)
- Fluxos para **Criação de usuário**, **Troca de perfil**, **Delegação de aprovações**, **Prorrogação de acesso**, **Atribuição** e **Remoção de perfil**.
- Controle de validade para terceiros e acessos temporários (**Por data** ou **Em dias**).
- **Gerador SNC (AD)** no formato `p:CN=<USUARIO>@<DOMINIO>`.
- Geração de **Log Anexo**, **Log GRC**, **Log Serv. Now** (com prazo limite de aprovação automático) e **Log de Encerramento**.

### BRM — Manutenção de Função
- Geração de **Log Técnico** com omissão automática de rótulos vazios e detecção de transações/objetos críticos.
- Geração de **E-mail de Cobrança** com assinatura configurável.
- Integração direta com o **Extrator SU53** para importar objetos e campos.

### Logs Gerais (15 modelos padrão + Personalizados)
- **15 modelos padronizados** de atendimento com saudação automática (**Bom dia / Boa tarde / Boa noite**), cálculo automático de prazos e senha padrão dinâmica.
- Criação, edição, exclusão e favoritos de **modelos personalizados** com variáveis dinâmicas `{{NomeDoCampo}}`.
- Destaque visual no console para placeholders pendentes antes da cópia.

### Extrator SU53
- Extração e consolidação em lote de logs **HTML**, **PDF** (`pdfjs-dist`) e **imagens/prints** via OCR local (`tesseract.js`).
- Identificação de objetos e valores críticos configuráveis, filtro por usuário, histórico de sessões, exportação para **Excel (`.xlsx`)** e envio direto para o módulo **BRM**.

### Monitoramento GRC
- Execução de **15 testes de auditoria configurados** (de um catálogo de 19 itens) sobre planilhas Excel (`ZBO103`, `ZBO104`, `ZBO108`, `AGR_USERS`, `USR05`, `AGR_DEFINE`, `SUIM`, `SAP_ALL`).
- Processamento **100% local no navegador** com leitura de datas seriais do Excel, visualização em **Console** (com edição, cópia e download `.txt`) ou **Tabela filtrável**, e exportação do resultado em **`.xlsx`**.

### Links, Histórico e Busca Rápida
- **Links Importantes** padrão e personalizados (com validação de protocolo `http://` / `https://`).
- **Histórico** persistido localmente (até 100 registros) com restauração de formulário, busca, backup/importação JSON e limpeza.
- **Busca rápida global (`Ctrl+K` / `Cmd+K`)** em módulos, modelos de logs, páginas do BasisNote, testes de monitoramento, links e histórico.

---

## Stack Tecnológica

- **React 19** + **TypeScript**
- **Vite 8** + **Tailwind CSS 4** + **Lucide React**
- **Supabase** (autenticação e sincronização opcional)
- **SheetJS (`xlsx`)**, **PDF.js (`pdfjs-dist`)**, **Tesseract.js**, **jsPDF**, **docx**, **DOMPurify**
- **PWA** (`vite-plugin-pwa`)
- **Vercel** (SPA estática em `dist/` + endpoint serverless `/api/keepalive`)

---

## Como Executar Localmente

### Pré-requisitos
- **Node.js 20+**

### Variáveis de Ambiente
Crie um arquivo `.env` com base em [`.env.example`](.env.example) caso deseje usar o Supabase:

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
CRON_SECRET=
```

> Sem as variáveis do Supabase, a aplicação ativa automaticamente o fallback local de autenticação no navegador.

### Instalação e Execução

```bash
# Clonar o repositório
git clone https://github.com/adrianopascoa/SAP-Basis.git
cd SAP-Basis

# Instalar dependências
npm install

# Iniciar em modo de desenvolvimento (http://localhost:3000)
npm run dev
```

### Outros Comandos

```bash
# Verificação de tipos TypeScript
npm run lint

# Executar testes unitários
npm test

# Build de produção (gera a pasta dist/)
npm run build

# Visualizar build de produção localmente
npm run preview
```

---

## Estrutura do Projeto

```text
├── api/
│   └── keepalive.ts        # Endpoint serverless (/api/keepalive) usado pelo cron da Vercel
├── public/                 # Ativos públicos estáticos e ícones PWA
├── src/
│   ├── components/         # Telas e componentes (BasisNote, ARM, BRM, Logs Gerais, SU53, Monitoramento GRC, Links, Histórico)
│   ├── hooks/              # Hooks compartilhados (tema, autocomplete)
│   ├── lib/                # Cliente Supabase e fallback local
│   ├── types/              # Definições de tipos TypeScript
│   ├── utils/              # Motores, geradores, validações, exportadores e testes (*.test.ts)
│   ├── workers/            # Web Workers (pré-processamento OCR)
│   ├── App.tsx             # Orquestração de rotas, sessão, preferências e layout principal
│   └── main.tsx            # Ponto de entrada da aplicação
├── index.html              # Documento HTML principal
├── vercel.json             # Build estático, cron keepalive, cache e headers de segurança
└── vite.config.ts          # Configuração Vite, PWA e cópia de assets locais (Tesseract/PDF.js)
```

---

## Segurança e Otimização (Vercel)

- **Headers de segurança** configurados em `vercel.json` (`Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`).
- **Sanitização contra XSS e Formula Injection:** HTML rico sanitizado via `DOMPurify` e células exportadas para Excel protegidas contra fórmulas (`=`, `+`, `-`, `@`).
- **Validação de armazenamento local e URLs:** dados do `localStorage` passam por validação de esquema e links aceitam apenas `http://` ou `https://`.
- **Carregamento sob demanda:** módulos e modais secundários usam `React.lazy` com code-splitting no build e cache imutável de ativos com hash.
