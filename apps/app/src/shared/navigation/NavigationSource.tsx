import { Pressable } from 'react-native';
import Transition from 'react-native-screen-transitions';

/** O Pressable do app com medição no toque; a tela real se expande a partir desta origem. */
export const NavigationSource = Transition.createBoundaryComponent(Pressable);
