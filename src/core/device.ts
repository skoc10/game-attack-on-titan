/** Dokunmatik cihaz (telefon, tablet): görüntü ayrıntısı ekran kartına göre kısılır. */
export const LOW_POWER = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
