// The screens' own words, for a form that is read in another language. The form's words come from the agency
// (`inLanguage` in types.ts). These are ours. Spanish is the only one written so far, and nobody has reviewed it.
import { createContext, useContext } from 'react';

import type { Language } from './types';

const ES: Record<string, string> = {
  'Ask me': 'Pregúnteme', 'Whole form': 'Todo el formulario', 'How to fill it in': 'Cómo llenarlo', Language: 'Idioma',
  Answer: 'Responder', 'Use a sample': 'Usar un ejemplo', 'Use a sample number': 'Usar un número de ejemplo', 'Type a sample answer': 'Escriba un ejemplo', 'Amount in dollars': 'Cantidad en dólares', 'A number': 'Un número', 'MM/DD/YYYY': 'MM/DD/AAAA',
  'That’s too long, or too short.': 'Es demasiado largo o demasiado corto.', 'That isn’t a phone number yet.': 'Eso todavía no es un número de teléfono.', 'Use a real date, as MM/DD/YYYY.': 'Use una fecha real, como MM/DD/AAAA.', 'Use an amount in dollars, within what the form takes.': 'Use una cantidad en dólares que acepte el formulario.', 'Use a number the form takes.': 'Use un número que acepte el formulario.',
  'Only {who} can read this number, and nobody types it here.': 'Solo {who} puede leer este número, y nadie lo escribe aquí.',
  'Done choosing': 'Listo', 'That’s all': 'Eso es todo', None: 'Ninguno', 'Leave it out': 'Omitir', 'Left out': 'Omitido', 'Choose all that apply': 'Marque todo lo que corresponda', 'Optional.': 'Opcional.',
  'Add a {each}': 'Agregar: {each}', 'Add another {each}': 'Agregar otro: {each}', 'Remove {each}': 'Quitar: {each}', '{each} listed': '{each}: en la lista', '{answer}. Change this answer': '{answer}. Cambiar esta respuesta',
  'From your verified ID': 'De su identificación verificada', 'You confirmed it by mail': 'Usted la confirmó por correo', 'From Family': 'De Familia', 'From your marriage record': 'De su acta de matrimonio', 'Goes with your verified identity': 'Va con su identidad verificada', 'Worked out from your answers': 'Calculado con sus respuestas',
  'I filled in your {facts}.': 'Ya llené: {facts}.', '{who} has one question for you.': '{who} tiene una pregunta para usted.', '{who} has {n} questions for you.': '{who} tiene {n} preguntas para usted.', '{who} has {n} questions for you, give or take.': '{who} tiene unas {n} preguntas para usted.',
  name: 'nombre', 'date of birth': 'fecha de nacimiento', 'mailing address': 'dirección postal', 'Social Security number': 'número de Seguro Social', 'children’s names': 'nombres de sus hijos', 'children’s birth dates': 'fechas de nacimiento de sus hijos', 'spouse’s name': 'nombre de su cónyuge', and: 'y',
  'That’s everything. Look it over before it goes.': 'Eso es todo. Revíselo antes de enviarlo.', '{n} left to answer': 'Faltan {n}', 'Fix this first': 'Corrija esto primero', Review: 'Revisar', 'Look it over': 'Revise sus respuestas', 'Nothing has gone to {who} yet.': 'Todavía no se ha enviado nada a {who}.',
  'What you sign': 'Lo que usted firma', 'This covers part of the form. It leaves out: {without}.': 'Esto cubre parte del formulario. No incluye: {without}.', 'Sign and send with {unlock}': 'Firmar y enviar con {unlock}', 'Change something': 'Cambiar algo', 'Not now': 'Ahora no', Done: 'Listo',
  'Sample answers only. Don’t type real details here.': 'Solo respuestas de ejemplo. No escriba datos reales aquí.', 'Only {who} can open your answers.': 'Solo {who} puede abrir sus respuestas.',
  'Sent to {who}': 'Enviado a {who}', '{who} decides what happens next.': '{who} decide lo que sigue.', 'Sealed on this phone': 'Sellado en este teléfono', 'Only {who} has the key.': 'Solo {who} tiene la llave.', 'Waiting for {who} to pick up': 'Esperando a que {who} lo reciba', '{who} has it': '{who} lo tiene', 'America is carrying it and can’t read it.': 'America lo lleva y no puede leerlo.', 'America kept no copy.': 'America no guardó copia.', 'See what America sees': 'Ver lo que ve America', 'Hide what America sees': 'Ocultar lo que ve America',
  'Find your answer': 'Busque su respuesta', '{n} more. Type to find yours.': 'Hay {n} más. Escriba para encontrar la suya.',
};
const ALL: Partial<Record<Language, Record<string, string>>> = { es: ES };

export type Say = (words: string, put?: Record<string, string | number>) => string;
export const sayer = (language: Language | null): Say => (words, put = {}) => {
  const all = language ? ALL[language] : undefined;
  return (all && Object.hasOwn(all, words) ? all[words] : words).replace(/\{(\w+)\}/g, (whole, key: string) => (Object.hasOwn(put, key) ? `${put[key]}` : whole));
};
export const Saying = createContext<{ say: Say; locale: string }>({ say: sayer(null), locale: 'en-US' });
export const useSay = () => useContext(Saying);
