import { circularOffset, paragraphs, readingTime } from './text';

describe('readingTime', () => {
  it('es al menos 1 minuto', () => {
    expect(readingTime({ summary: 'Hola', body: '' })).toBe(1);
  });

  it('calcula 200 palabras por minuto', () => {
    expect(readingTime({ summary: '', body: Array(1000).fill('palabra').join(' ') })).toBe(5);
  });
});

describe('paragraphs', () => {
  it('separa por líneas en blanco e ignora espacios sobrantes', () => {
    expect(paragraphs('Uno.\n\n  Dos.  \n \nTres.')).toEqual(['Uno.', 'Dos.', 'Tres.']);
    expect(paragraphs('')).toEqual([]);
  });
});

describe('circularOffset', () => {
  it('devuelve la distancia más corta en un círculo', () => {
    expect(circularOffset(0, 0, 8)).toBe(0);
    expect(circularOffset(1, 0, 8)).toBe(1);
    expect(circularOffset(7, 0, 8)).toBe(-1);
    expect(circularOffset(0, 7, 8)).toBe(1);
    expect(circularOffset(2, 0, 3)).toBe(-1);
  });
});
