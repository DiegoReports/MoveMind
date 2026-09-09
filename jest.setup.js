// Mock oficial do AsyncStorage p/ Jest (não existe módulo nativo fora de um app rodando de verdade).
// https://react-native-async-storage.github.io/async-storage/docs/advanced/jest
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
