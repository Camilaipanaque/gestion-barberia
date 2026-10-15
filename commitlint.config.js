module.exports = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'scope-enum': [
      2,
      'always',
      [
        'api',
        'web',
        'e2e',
        'agenda',
        'clientes',
        'ventas',
        'inventario',
        'fidelizacion',
        'reportes',
        'identidad',
        'infra',
        'docs',
      ],
    ],
  },
};
