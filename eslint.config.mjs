import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: [
      'dist/**/*',
      'frontend/**/*',
      'workers/**/*',
      'refs/**/*',
      'docs/**/*',
      'node_modules/**/*',
      'public/**/*',
    ],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
