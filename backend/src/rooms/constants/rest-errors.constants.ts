export const REST_ERRORS = {
  INVALID_START_DATE: 'La fecha de inicio no es válida.',
  START_DATE_IN_PAST: 'La fecha de inicio no puede ser anterior a hoy.',
  INVALID_END_DATE: 'La fecha de cierre no es válida.',
  END_DATE_BEFORE_START:
    'La fecha de cierre debe ser posterior a la fecha de inicio.',
  END_DATE_WITHOUT_START:
    'No puedes definir una fecha de cierre sin una fecha de inicio.',
  INVALID_FILE_FORMAT: 'Solo se permiten archivos PDF o ePub',
  INVALID_FILE_CONTENT:
    'El archivo no es un PDF o ePub válido. Revisá que no esté dañado o renombrado.',
  EMAIL_SEND_FAILED:
    'No pudimos enviar el mail de activación. Revisá la dirección e intentá de nuevo en unos minutos.',
  MISSING_FILE: 'No se ha subido ningún archivo o el formato es inválido',
  ROOM_NOT_FOUND: 'La sala con el pin no existe:',
  ROOM_ID_NOT_FOUND: 'La sala no existe.',
  INVALID_TOKEN: 'Token inválido o no encontrado.',
  TOKEN_ALREADY_USED: 'Este link ya fue utilizado.',
  TOKEN_EXPIRED: 'Este link ha expirado.',
};
