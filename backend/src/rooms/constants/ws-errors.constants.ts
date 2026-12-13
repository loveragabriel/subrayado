export const WS_ERRORS = {
  ROOM_NOT_FOUND: { code: 'ROOM_NOT_FOUND', message: 'Sala no encontrada' },
  NOT_IN_ROOM: {
    code: 'NOT_IN_ROOM',
    message: 'No te uniste a esta sala',
  },
  ROOM_FULL: {
    code: 'ROOM_FULL',
    message: 'La sala alcanzó el límite de usuarios',
  },
  HIGHLIGHT_ERROR: {
    code: 'HIGHLIGHT_ERROR',
    message: 'Error al crear el subrayado',
  },
  ADD_WORD_ERROR: {
    code: 'ADD_WORD_ERROR',
    message: 'Error al agregar palabra al glosario',
  },
  RATE_LIMIT_EXCEEDED: {
    code: 'RATE_LIMIT_EXCEEDED',
    message: 'Has superado el límite de requests permitidos',
  },
  INVALID_PAYLOAD: {
    code: 'INVALID_PAYLOAD',
    message: 'Los datos enviados no son válidos',
  },
  INTERNAL_ERROR: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
};
