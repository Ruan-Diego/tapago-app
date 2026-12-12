import { useWatch, type Control, type FieldValues, type Path } from 'react-hook-form';

/**
 * Se os campos obrigatórios já têm algo escrito: é o que deixa o botão de salvar verde. Se o que
 * foi escrito vale, quem diz é o esquema, ao salvar.
 */
export function useFilled<Values extends FieldValues, Output>(
  control: Control<Values, unknown, Output>,
  names: readonly Path<Values>[],
): boolean {
  const values: readonly unknown[] = useWatch({ control, name: names });
  return values.every((value) => String(value ?? '').trim() !== '');
}
