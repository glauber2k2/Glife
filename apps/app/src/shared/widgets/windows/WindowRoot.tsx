// Base das janelas que abrem fora do app (sem as telas, a sessão nem o banco): tema, margens seguras e teclado.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { useState, type ReactNode } from 'react';
import { Appearance } from 'react-native';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ThemeProvider, useTheme } from '@/shared/ui';
import { createThemePreferenceStore } from '@/shared/ui/theme/preferenceStore';

const themeStore = createThemePreferenceStore(AsyncStorage);

const ThemedStatusBar = () => <StatusBar style={useTheme().scheme === 'dark' ? 'light' : 'dark'} />;

/** `opaque`: a janela cobre a tela, então a barra de status segue o tema. */
export function WindowRoot({ opaque, children }: { opaque?: boolean; children: ReactNode }) {
  // Com o app fora da tela, o React Native não vê o aparelho trocar de tema; 'auto' (o padrão do app) relê o atual.
  useState(() => Appearance.setColorScheme('auto'));
  return (
    <SafeAreaProvider>
      <KeyboardProvider>
        <ThemeProvider store={themeStore}>
          {opaque && <ThemedStatusBar />}
          {children}
        </ThemeProvider>
      </KeyboardProvider>
    </SafeAreaProvider>
  );
}
