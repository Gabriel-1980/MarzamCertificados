/**
 * Configuración de Supabase
 * -------------------------
 * Modifica estas variables con tus credenciales de Supabase.
 *
 * IMPORTANTE: En producción, estas credenciales deberían estar
 * en variables de entorno del servidor, no expuestas en el cliente.
 */

window.CONFIG = {
  // URL de tu instancia de Supabase (ejemplo: https://abc123.supabase.co)
  SUPABASE_URL: "http://192.168.0.123:8001",

  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzU0NjI5MjAwLCJleHAiOjE5MTIzOTU2MDB9.Dn3mjeUbBbNk4l64xFjhF1s0IFPqju76XD3eh_T5w88",

  // Nombre de la tabla en Supabase
  TABLE_NAME: "p12_files",

  // Debe ser una cadena de al menos 32 caracteres
  ENCRYPTION_KEY: "tu-clave-secreta-de-32-caracteres!!",

  // Configuración de la aplicación
  APP: {
    // Filas por página por defecto
    DEFAULT_ROWS_PER_PAGE: 10,

    // Días de anticipación para advertencia de expiración
    WARNING_DAYS: 30,

    // Días de anticipación para estado crítico
    CRITICAL_DAYS: 7,
  },
}

console.log("[v0] config.js loaded")
console.log("[v0] CONFIG.SUPABASE_URL:", window.CONFIG.SUPABASE_URL)
