import { Image } from 'react-native';

const marks = {
  login: require('../../assets/marks/login.png'),
  loginWhite: require('../../assets/marks/login-white.png'),
  wordmark: require('../../assets/marks/login-wordmark.png'),
  irs: require('../../assets/marks/irs.png'),
  irsBlue: require('../../assets/marks/irs-blue.png'),
};

export type MarkName = keyof typeof marks;

/** A printed agency mark. The words beside it carry the name, so the picture itself is hidden from a screen reader. */
export function Mark({ name, width, height = width }: { name: MarkName; width: number; height?: number }) {
  return <Image aria-hidden accessible={false} source={marks[name]} resizeMode="contain" style={{ width, height }} />;
}
