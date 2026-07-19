module.exports = {
  testEnvironment: 'node',
  collectCoverageFrom: ['**/*.(t|j)s', '!**/node_modules/**', '!dist/**', '!coverage/**'],
  coverageDirectory: './coverage',
  coverageReporters: ['json', 'html'],
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {
      tsconfig: {
        target: 'ES6',
      },
      },
    ],
  },
};
