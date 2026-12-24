(() => {
  const ARM_FIELD_GROUPS = [
    {
      group: 'Solicitante e Chamado',
      fields: [
        { key: 'abertoPor', label: 'Solicitante' },
        { key: 'cargoSolicitante', label: 'Cargo Solicitante' },
        { key: 'deptSolicitante', label: 'Dept. Solicitante' },
        { key: 'chamado', label: 'Chamado' },
        { key: 'grcRequestNumber', label: 'Nº solicitação GRC' },
        { key: 'aprovador1', label: '1º Aprovador' },
        { key: 'aprovador2', label: '2º Aprovador' },
      ],
    },
    {
      group: 'Usuário e Acesso',
      fields: [
        { key: 'nomeCompleto', label: 'Nome Completo' },
        { key: 'usuarioSap', label: 'Usuário SAP' },
        { key: 'usuarioCopiaSap', label: 'Usuário Cópia SAP' },
        { key: 'cargo', label: 'Cargo' },
        { key: 'departamento', label: 'Departamento' },
        { key: 'perfil', label: 'Perfil', multiline: true },
        { key: 'dePerfil', label: 'De Perfil', multiline: true },
        { key: 'paraPerfil', label: 'Para Perfil', multiline: true },
        { key: 'prorrogarPerfil', label: 'Prorrogar Perfil', multiline: true },
        { key: 'ambiente', label: 'Ambiente' },
        { key: 'usuarioAd', label: 'Usuário AD (SNC)' },
        { key: 'questionario', label: 'Questionário', multiline: true },
      ],
    },
    {
      group: 'Delegação de Aprovações',
      fields: [
        { key: 'delegarPerfil', label: 'Delegar Perfil', multiline: true },
        { key: 'usuarioAtualAprovador', label: 'Usuário Atual Aprovador' },
        { key: 'nomeAtualAprovadorCargo', label: 'Nome/Cargo Atual Aprovador' },
        { key: 'usuarioNovoAprovador', label: 'Usuário Novo Aprovador' },
        { key: 'nomeNovoAprovadorCargo', label: 'Nome/Cargo Novo Aprovador' },
      ],
    },
  ];

  const ARM_FIELDS_BY_KEY = {};
  for (const grp of ARM_FIELD_GROUPS) {
    for (const f of grp.fields) {
      ARM_FIELDS_BY_KEY[f.key] = { ...f, group: grp.group };
    }
  }

  const ARM_REQUEST_TYPES = [
    { id: 'Criação de usuário', desc: 'Novo usuário SAP e cópia de acesso' },
    { id: 'Troca de perfil', desc: 'Substituição de perfil (De / Para)' },
    { id: 'Delegação de aprovações', desc: 'Transferência de aprovações entre usuários' },
    { id: 'Prorrogação de acesso', desc: 'Extensão de validade de perfil existente' },
    { id: 'Atribuição de perfil', desc: 'Inclusão de novos perfis ao usuário' },
    { id: 'Remoção de perfil', desc: 'Retirada de perfis do usuário' },
  ];

  globalThis.SAP_BASIS_ARM_SCHEMA = {
    ARM_FIELD_GROUPS,
    ARM_FIELDS_BY_KEY,
    ARM_REQUEST_TYPES,
    DEFAULT_APP_URL: 'http://localhost:3001',
  };
})();
