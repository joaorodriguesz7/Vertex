export const FIXTURE_USERS = {
  alice: {
    id: "user-fixture-alice-001",
    name: "Alice Pesquisadora",
    email: "alice@vertex.test",
  },
  bob: {
    id: "user-fixture-bob-002",
    name: "Bob Revisor",
    email: "bob@vertex.test",
  },
  clara: {
    id: "user-fixture-clara-003",
    name: "Clara Leitora",
    email: "clara@vertex.test",
  },
} as const;

export const FIXTURE_WORKSPACES = {
  alicePrimary: {
    name: "Pesquisa em Sistemas Distribuídos",
    description: "Fontes acadêmicas, notas de leitura e sínteses sobre consenso.",
  },
  aliceSecondary: {
    name: "Arquitetura de Informação",
    description: "Referências editoriais e estudos de visualização espacial.",
  },
  bobPrivate: {
    name: "Caderno Privado do Bob",
    description: "Workspace estritamente privado do usuário B para testes anti-IDOR.",
  },
} as const;

export const FORGED_UUID = "00000000-0000-4000-8000-000000000999";
