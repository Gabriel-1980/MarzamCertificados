/**
 * Aplicación de Gestión de Certificados PDF
 * =========================================
 * Lógica principal de la aplicación
 */
// Verificar que CONFIG esté disponible desde config.js
const APP_SETTINGS = {
  DEFAULT_ROWS_PER_PAGE: 10,
  CRITICAL_DAYS: 30,
  WARNING_DAYS: 60,
}

if (!window.CONFIG) {
  console.error("[v0] ERROR: CONFIG not loaded. Make sure config.js is loaded before app.js")
  // Mostrar error cuando el DOM esté listo
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      showError("Error: config.js no se cargó correctamente. Verifica que el archivo exista.")
    })
  } else {
    showError("Error: config.js no se cargó correctamente. Verifica que el archivo exista.")
  }
} else if (window.CONFIG.SUPABASE_URL === "TU_SUPABASE_URL_AQUI") {
  console.warn("[v0] WARNING: Supabase not configured. Using sample data.")
} else {
  console.log("[v0] CONFIG loaded successfully")
  console.log("[v0] Supabase URL:", window.CONFIG.SUPABASE_URL)
}

// ============================================
// VARIABLES GLOBALES
// ============================================
let certificates = []
let filteredCertificates = []
let currentPage = 1
let rowsPerPage = 10
let currentFilter = "all"
let deleteId = null
let selectedFile = null
let selectedFileBase64 = null
let pendingCertificateFile = null
let pendingCertificateExtension = null
let pendingProcessingEl = null
let pendingExtractedEl = null

// ============================================
// FUNCIONES DE UTILIDAD
// ============================================

function calcularEstado(fechaVence) {
  if (!fechaVence) return { status: "sin-fecha", label: "Sin fecha", color: "gray" }

  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  const vencimiento = new Date(fechaVence)
  const diffTime = vencimiento - hoy
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))

  if (diffDays < 0) {
    return {
      status: "vencido",
      label: "Vencido",
      color: "red",
      dias: Math.abs(diffDays),
      texto: `${Math.abs(diffDays)} días vencido`,
    }
  } else if (diffDays <= APP_SETTINGS.CRITICAL_DAYS) {
    return { status: "critico", label: "Crítico", color: "yellow", dias: diffDays, texto: `${diffDays} días restantes` }
  } else if (diffDays <= APP_SETTINGS.WARNING_DAYS) {
    return {
      status: "advertencia",
      label: "Advertencia",
      color: "blue",
      dias: diffDays,
      texto: `${diffDays} días restantes`,
    }
  } else {
    return { status: "vigente", label: "Vigente", color: "green", dias: diffDays, texto: `${diffDays} días restantes` }
  }
}

function formatDate(dateStr) {
  if (!dateStr) return "-"
  const date = new Date(dateStr)
  return date.toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" })
}

function formatDateTime(dateStr) {
  if (!dateStr) return "-"
  const date = new Date(dateStr)
  return date.toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function getBadgeHTML(estado) {
  const colors = {
    green: "bg-green-100 text-green-800 border-green-200",
    blue: "bg-blue-100 text-blue-800 border-blue-200",
    yellow: "bg-yellow-100 text-yellow-800 border-yellow-200",
    red: "bg-red-100 text-red-800 border-red-200",
    gray: "bg-gray-100 text-gray-600 border-gray-200",
  }
  const icons = {
    green: "✓",
    blue: "i",
    yellow: "⚠",
    red: "!",
    gray: "-",
  }
  return `<span class="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium border ${colors[estado.color]}">
    <span class="w-4 h-4 rounded-full flex items-center justify-center text-[10px] ${estado.color === "green" ? "bg-green-500" : estado.color === "blue" ? "bg-blue-500" : estado.color === "yellow" ? "bg-yellow-500" : estado.color === "red" ? "bg-red-500" : "bg-gray-400"} text-white">${icons[estado.color]}</span>
    ${estado.label}
  </span>`
}

function togglePassword() {
  const input = document.getElementById("file_password")
  const icon = document.getElementById("eyeIcon")
  if (input.type === "password") {
    input.type = "text"
    icon.innerHTML =
      '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>'
  } else {
    input.type = "password"
    icon.innerHTML =
      '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>'
  }
}

// ============================================
// FUNCIONES DE MANEJO DE ARCHIVOS
// ============================================

function handleFileSelect(event) {
  const file = event.target.files[0]
  if (file) {
    processSelectedFile(file)
  }
}

async function processSelectedFile(file) {
  selectedFile = file

  // Auto-completar nombre del archivo
  document.getElementById("file").value = file.name

  // Mostrar info del archivo seleccionado
  document.getElementById("selectedFileName").textContent = file.name
  document.getElementById("fileInfo").classList.remove("hidden")
  document.getElementById("dropZone").classList.add("hidden")

  // Obtener extensión del archivo
  const fileExtension = file.name.substring(file.name.lastIndexOf(".")).toLowerCase()

  // Mostrar indicador de procesamiento
  const processingEl = document.getElementById("pdfProcessing")
  const extractedEl = document.getElementById("pdfExtracted")
  if (processingEl) processingEl.classList.remove("hidden")
  if (extractedEl) extractedEl.classList.add("hidden")

  // Detectar si es un archivo binario que no se puede leer como texto
  const certificateExtensions = [".p12", ".pfx", ".p7b", ".cer", ".crt", ".key", ".pem", ".der"]
  const binaryExtensions = [".zip", ".rar", ".7z", ".tar", ".gz", ".exe", ".dll", ".bin", ".img", ".iso"]
  const isCertificate = certificateExtensions.includes(fileExtension)
  const isBinary = binaryExtensions.includes(fileExtension)

  try {
    // Convertir archivo a Base64
    const base64Content = await fileToBase64(file)
    selectedFileBase64 = base64Content
    document.getElementById("file_content").value = base64Content

    // Leer contenido del archivo según su tipo
    let fileText = ""
    let needsPassword = false
    
    // Para certificados P12/PFX, siempre intentar leer sin contraseña primero
    if (certificateExtensions.includes(fileExtension) && (fileExtension === ".p12" || fileExtension === ".pfx")) {
      try {
        fileText = await readFileContent(file, fileExtension, "")
        // Si retorna string vacío, necesita contraseña
        if (!fileText || fileText.trim().length === 0) {
          needsPassword = true
          console.log("[v0] Certificado P12 requiere contraseña (retornó vacío)")
        }
      } catch (p12Error) {
        // Si falla sin contraseña, necesita contraseña
        needsPassword = true
        console.log("[v0] Certificado P12 requiere contraseña:", p12Error.message)
      }
      
      // Si necesita contraseña, abrir modal inmediatamente
      if (needsPassword) {
        await requestPasswordForCertificate(file, fileExtension, processingEl, extractedEl)
        return // Salir aquí, el procesamiento continuará cuando se ingrese la contraseña
      }
    } else {
      // Para otros tipos de archivos, intentar leer normalmente
      try {
        fileText = await readFileContent(file, fileExtension)
      } catch (readError) {
        console.warn("[v0] No se pudo leer el contenido del archivo:", readError)
      }
    }

    // Buscar fecha de expiración en el texto extraído
    if (fileText && fileText.trim().length > 0) {
      const expirationDate = findExpirationDate(fileText)

      if (processingEl) processingEl.classList.add("hidden")

      if (expirationDate) {
        document.getElementById("expiration_date").value = expirationDate
        if (extractedEl) {
          extractedEl.classList.remove("hidden")
          extractedEl.classList.add("text-green-600")
          extractedEl.classList.remove("text-yellow-600")
          extractedEl.textContent = `✓ Fecha de expiración encontrada: ${formatDateForDisplay(expirationDate)}`
        }
      } else {
        if (extractedEl) {
          extractedEl.classList.remove("hidden")
          extractedEl.classList.remove("text-green-600")
          extractedEl.classList.add("text-yellow-600")
          extractedEl.textContent = "⚠ No se encontró fecha de expiración en el archivo. Ingrésala manualmente."
        }
      }
    } else {
      // Si no se pudo leer el contenido, mostrar mensaje apropiado
      if (processingEl) processingEl.classList.add("hidden")
      if (extractedEl) {
        extractedEl.classList.remove("hidden")
        extractedEl.classList.remove("text-green-600")
        extractedEl.classList.add("text-yellow-600")
        
        // Mensaje específico según el tipo de archivo
        // Si necesita contraseña, el modal ya se abrió en requestPasswordForCertificate
        if (!needsPassword) {
          if (isCertificate && (fileExtension === ".p12" || fileExtension === ".pfx")) {
            // Si es P12/PFX y no se detectó que necesita contraseña, intentar abrir el modal de todas formas
            await requestPasswordForCertificate(file, fileExtension, processingEl, extractedEl)
            return
          } else if (isCertificate) {
            extractedEl.textContent = "ℹ Este tipo de archivo (certificado) no contiene texto legible. Por favor ingresa la fecha de expiración manualmente."
          } else if (isBinary) {
            extractedEl.textContent = "ℹ Este archivo binario no contiene texto legible. Por favor ingresa la fecha de expiración manualmente."
          } else {
            extractedEl.textContent = "⚠ No se pudo leer el contenido del archivo. Ingrésala la fecha de expiración manualmente."
          }
        }
      }
    }
  } catch (error) {
    console.error("[v0] Error processing file:", error)
    if (processingEl) processingEl.classList.add("hidden")
    showFileError("Error al procesar el archivo: " + error.message)
  }
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.readAsDataURL(file)
    reader.onload = () => resolve(reader.result)
    reader.onerror = (error) => reject(error)
  })
}

async function readFileContent(file, fileExtension, password = "") {
  const textExtensions = [".txt", ".csv", ".log", ".md", ".json", ".xml", ".html", ".htm", ".css", ".js", ".ts", ".jsx", ".tsx", ".py", ".java", ".cpp", ".c", ".h", ".sql", ".yaml", ".yml", ".ini", ".conf", ".config", ".properties"]
  const pdfExtensions = [".pdf"]
  const jsonExtensions = [".json"]
  const xmlExtensions = [".xml", ".html", ".htm", ".xhtml"]
  const certificateExtensions = [".p12", ".pfx"]
  const otherCertificateExtensions = [".p7b", ".cer", ".crt", ".pem", ".der"]
  // Archivos binarios que no se pueden leer como texto
  const binaryExtensions = [".zip", ".rar", ".7z", ".tar", ".gz", ".exe", ".dll", ".bin", ".img", ".iso", ".key"]

  // Si es un certificado PKCS#12, intentar leerlo
  if (certificateExtensions.includes(fileExtension)) {
    try {
      const result = await extractTextFromP12(file, password)
      return result
    } catch (error) {
      console.warn("[v0] Error leyendo certificado P12:", error)
      // Si no hay contraseña o la contraseña es incorrecta, lanzar el error para que se detecte arriba
      if (!password || password.trim() === "") {
        throw error // Lanzar error si no hay contraseña para que se abra el modal
      }
      return "" // Si hay contraseña pero es incorrecta, retornar vacío
    }
  }

  // Otros tipos de certificados (pueden ser texto o binario)
  if (otherCertificateExtensions.includes(fileExtension)) {
    try {
      // Intentar leer como texto primero (PEM es texto, DER es binario)
      if (fileExtension === ".pem" || fileExtension === ".cer" || fileExtension === ".crt") {
        const text = await readTextFile(file)
        return text
      } else {
        // Para otros, intentar parsear como certificado
        return await extractTextFromCertificate(file, fileExtension)
      }
    } catch (error) {
      console.warn("[v0] Error leyendo certificado:", error)
      return ""
    }
  }

  // Si es un archivo binario conocido, no intentar leerlo como texto
  if (binaryExtensions.includes(fileExtension)) {
    return ""
  }

  // Intentar leer como texto si es un tipo de texto conocido
  if (textExtensions.includes(fileExtension) || jsonExtensions.includes(fileExtension) || xmlExtensions.includes(fileExtension)) {
    try {
      return await readTextFile(file)
    } catch (error) {
      console.warn("[v0] Error leyendo archivo de texto:", error)
      return ""
    }
  }

  // Si es PDF, usar la función existente
  if (pdfExtensions.includes(fileExtension)) {
    try {
      const arrayBuffer = await file.arrayBuffer()
      return await extractTextFromPDF(arrayBuffer)
    } catch (error) {
      console.warn("[v0] Error leyendo PDF:", error)
      return ""
    }
  }

  // Para otros tipos de archivo, intentar leer como texto UTF-8
  // Muchos archivos (como DOCX, XLSX) son técnicamente ZIP con XML dentro,
  // pero necesitaríamos librerías especiales para leerlos correctamente
  try {
    return await readTextFile(file)
  } catch (error) {
    // Si falla, probablemente es binario y no podemos leerlo
    console.warn("[v0] No se pudo leer el archivo como texto:", error)
    return ""
  }
}

function readTextFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        resolve(e.target.result)
      } catch (error) {
        reject(error)
      }
    }
    reader.onerror = (error) => reject(error)
    
    // Intentar leer como texto UTF-8
    reader.readAsText(file, "UTF-8")
  })
}

async function extractTextFromP12(file, password = "") {
  return new Promise(async (resolve, reject) => {
    try {
      // Verificar que forge esté disponible
      if (typeof forge === 'undefined') {
        reject(new Error("La biblioteca Forge no está cargada"))
        return
      }

      const arrayBuffer = await file.arrayBuffer()
      // Convertir ArrayBuffer a string binario que forge puede leer
      const bytes = new Uint8Array(arrayBuffer)
      const p12Der = forge.util.createBuffer(bytes)
      
      // Intentar leer el certificado con la contraseña proporcionada
      let p12
      let lastError = null
  
      // Intentar con contraseña vacía primero si no se proporcionó
      const passwordsToTry = password ? [password] : ["", null]
      
      for (const pwd of passwordsToTry) {
        try {
          const p12Asn1 = forge.asn1.fromDer(p12Der)
          p12 = forge.pkcs12.pkcs12FromAsn1(p12Asn1, false, pwd || "")
          // Si llegamos aquí, la contraseña funcionó
          lastError = null
          break
        } catch (err) {
          lastError = err
          // Si esta es la última contraseña a intentar, lanzar el error
          if (pwd === passwordsToTry[passwordsToTry.length - 1]) {
            throw err
          }
          // Continuar con la siguiente contraseña
          continue
        }
      }

      if (!p12) {
        reject(lastError || new Error("No se pudo leer el archivo P12"))
        return
      }

      // Buscar certificados en el archivo P12
      const certBags = p12.getBags({ bagType: forge.pki.oids.certBag })
      let certBag = null
      
      // Buscar en diferentes bags
      if (certBags && certBags[forge.pki.oids.certBag]) {
        certBag = certBags[forge.pki.oids.certBag]
      }
      
      // Si no se encuentra en certBag, buscar en cualquier bag
      if (!certBag || certBag.length === 0) {
        const allBags = p12.getBags()
        for (const bagType in allBags) {
          const bags = allBags[bagType]
          if (bags && bags.length > 0 && bags[0].cert) {
            certBag = bags
            break
          }
        }
      }
      
      if (!certBag || certBag.length === 0 || !certBag[0].cert) {
        reject(new Error("No se encontró certificado en el archivo P12"))
        return
      }

      // Obtener el primer certificado
      const cert = certBag[0].cert
      
      // Extraer información del certificado
      const validTo = cert.validity.notAfter
      const validFrom = cert.validity.notBefore
      
      // Formatear fecha de expiración como YYYY-MM-DD
      const expirationDate = new Date(validTo)
      const year = expirationDate.getFullYear()
      const month = String(expirationDate.getMonth() + 1).padStart(2, '0')
      const day = String(expirationDate.getDate()).padStart(2, '0')
      const formattedDate = `${year}-${month}-${day}`
      
      // Obtener nombres del certificado
      const issuerCN = cert.issuer.getField('CN')?.value || cert.issuer.getField('O')?.value || 'N/A'
      const subjectCN = cert.subject.getField('CN')?.value || cert.subject.getField('O')?.value || 'N/A'
      
      // Crear texto con información del certificado para buscar fechas
      const certInfo = `
        Certificado P12
        Válido desde: ${validFrom}
        Válido hasta: ${validTo}
        Fecha de expiración: ${formattedDate}
        Emisor: ${issuerCN}
        Sujeto: ${subjectCN}
      `
      
      resolve(certInfo)
    } catch (error) {
      reject(error)
    }
  })
}

async function extractTextFromCertificate(file, fileExtension) {
  try {
    // Para certificados PEM, leer como texto
    if (fileExtension === ".pem" || fileExtension === ".cer" || fileExtension === ".crt") {
      const text = await readTextFile(file)
      // Si es PEM, intentar parsear con forge
      if (text.includes("BEGIN CERTIFICATE")) {
        try {
          if (typeof forge !== 'undefined') {
            const cert = forge.pki.certificateFromPem(text)
            const validTo = cert.validity.notAfter
            const expirationDate = new Date(validTo)
            const year = expirationDate.getFullYear()
            const month = String(expirationDate.getMonth() + 1).padStart(2, '0')
            const day = String(expirationDate.getDate()).padStart(2, '0')
            const formattedDate = `${year}-${month}-${day}`
            
            return `
              Certificado
              Válido hasta: ${validTo}
              Fecha de expiración: ${formattedDate}
              Emisor: ${cert.issuer.getField('CN')?.value || 'N/A'}
              Sujeto: ${cert.subject.getField('CN')?.value || 'N/A'}
            `
          }
        } catch (e) {
          // Si falla el parseo, devolver el texto original
          return text
        }
      }
      return text
    }
    
    // Para otros formatos, intentar leer como texto
    return await readTextFile(file)
  } catch (error) {
    console.warn("[v0] Error leyendo certificado:", error)
    return ""
  }
}

async function requestPasswordForCertificate(file, fileExtension, processingEl, extractedEl) {
  // Guardar referencia al archivo y elementos para usar en el modal
  pendingCertificateFile = file
  pendingCertificateExtension = fileExtension
  pendingProcessingEl = processingEl
  pendingExtractedEl = extractedEl

  // Ocultar indicadores de procesamiento
  if (processingEl) processingEl.classList.add("hidden")
  
  // Abrir modal de contraseña
  openPasswordModal(file.name)
}

function openPasswordModal(fileName) {
  const modal = document.getElementById("passwordModal")
  const fileNameEl = document.getElementById("passwordModalFileName")
  const passwordInput = document.getElementById("modalPasswordInput")
  const errorEl = document.getElementById("passwordModalError")
  const processBtn = document.querySelector("#passwordModal button[onclick='processCertificatePassword()']")
  
  console.log("[v0] Abriendo modal de contraseña para:", fileName)
  
  if (!modal) {
    console.error("[v0] ERROR: No se encontró el elemento passwordModal en el HTML")
    return
  }
  
  // Mostrar nombre del archivo
  if (fileNameEl) fileNameEl.textContent = fileName
  
  // Limpiar campo y errores
  if (passwordInput) passwordInput.value = ""
  if (errorEl) {
    errorEl.classList.add("hidden")
    errorEl.textContent = ""
  }
  
  // Resetear estado del botón
  if (processBtn) {
    processBtn.disabled = false
    processBtn.textContent = "Procesar"
  }
  
  // Mostrar modal
  modal.classList.remove("hidden")
  modal.classList.add("flex")
  
  console.log("[v0] Modal abierto, clases:", modal.className)
  
  // Enfocar campo de contraseña
  setTimeout(() => {
    if (passwordInput) {
      passwordInput.focus()
      console.log("[v0] Campo de contraseña enfocado")
    }
  }, 100)
  
  // Permitir cerrar con Escape
  const handleEscape = (e) => {
    if (e.key === "Escape" && !modal.classList.contains("hidden")) {
      closePasswordModal()
      document.removeEventListener("keydown", handleEscape)
    }
  }
  document.addEventListener("keydown", handleEscape)
  
  // Permitir procesar con Enter
  if (passwordInput) {
    const handleEnter = (e) => {
      if (e.key === "Enter" && !modal.classList.contains("hidden")) {
        processCertificatePassword()
        passwordInput.removeEventListener("keydown", handleEnter)
      }
    }
    passwordInput.addEventListener("keydown", handleEnter)
  }
}

function closePasswordModal() {
  const modal = document.getElementById("passwordModal")
  const processBtn = document.querySelector("#passwordModal button[onclick='processCertificatePassword()']")
  
  if (modal) {
    modal.classList.add("hidden")
    modal.classList.remove("flex")
  }
  
  // Resetear estado del botón
  if (processBtn) {
    processBtn.disabled = false
    processBtn.textContent = "Procesar"
  }
  
  // Limpiar referencias
  pendingCertificateFile = null
  pendingCertificateExtension = null
  pendingProcessingEl = null
  pendingExtractedEl = null
}

async function processCertificatePassword() {
  const passwordInput = document.getElementById("modalPasswordInput")
  const errorEl = document.getElementById("passwordModalError")
  const processBtn = document.querySelector("#passwordModal button[onclick='processCertificatePassword()']")
  
  if (!passwordInput || !pendingCertificateFile) return
  
  const password = passwordInput.value.trim()
  
  if (!password) {
    if (errorEl) {
      errorEl.textContent = "Por favor ingresa la contraseña del certificado."
      errorEl.classList.remove("hidden")
    }
    return
  }
  
  // Ocultar error anterior
  if (errorEl) errorEl.classList.add("hidden")
  
  // Deshabilitar botón y mostrar procesamiento
  if (processBtn) {
    processBtn.disabled = true
    processBtn.textContent = "Procesando..."
  }
  
  try {
    // Intentar leer el certificado con la contraseña
    const fileText = await readFileContent(pendingCertificateFile, pendingCertificateExtension, password)
    
    if (fileText) {
      // Buscar fecha de expiración, vencimiento, caducidad o "valido hasta"
      const expirationDate = findExpirationDate(fileText)
      
      // Cerrar modal
      closePasswordModal()
      
      // Guardar contraseña en el campo del formulario
      const formPasswordInput = document.getElementById("file_password")
      if (formPasswordInput) formPasswordInput.value = password
      
      // Mostrar resultado
      if (pendingProcessingEl) pendingProcessingEl.classList.add("hidden")
      
      if (expirationDate) {
        // Autocompletar fecha de expiración
        document.getElementById("expiration_date").value = expirationDate
        
        if (pendingExtractedEl) {
          pendingExtractedEl.classList.remove("hidden")
          pendingExtractedEl.classList.add("text-green-600")
          pendingExtractedEl.classList.remove("text-yellow-600")
          pendingExtractedEl.textContent = `✓ Fecha de expiración encontrada: ${formatDateForDisplay(expirationDate)}`
        }
        
        // Mostrar notificación de éxito
        showSuccess("✓ Certificado procesado exitosamente. Fecha de expiración extraída automáticamente.")
      } else {
        if (pendingExtractedEl) {
          pendingExtractedEl.classList.remove("hidden")
          pendingExtractedEl.classList.remove("text-green-600")
          pendingExtractedEl.classList.add("text-yellow-600")
          pendingExtractedEl.textContent = "⚠ No se encontró fecha de expiración en el certificado. Por favor ingrésala manualmente."
        }
        showWarning("Certificado procesado pero no se encontró fecha de expiración. Por favor ingrésala manualmente.")
      }
    } else {
      // Mostrar error de contraseña incorrecta
      if (errorEl) {
        errorEl.textContent = "Contraseña incorrecta. Por favor verifica e intenta nuevamente."
        errorEl.classList.remove("hidden")
      }
      if (processBtn) {
        processBtn.disabled = false
        processBtn.textContent = "Procesar"
      }
      showError("Contraseña incorrecta. Por favor verifica e intenta nuevamente.")
    }
  } catch (error) {
    console.error("[v0] Error procesando certificado con contraseña:", error)
    
    // Mostrar error
    if (errorEl) {
      errorEl.textContent = "Contraseña incorrecta o error al leer el certificado. Verifica la contraseña e intenta nuevamente."
      errorEl.classList.remove("hidden")
    }
    if (processBtn) {
      processBtn.disabled = false
      processBtn.textContent = "Procesar"
    }
    showError("Error al procesar el certificado. Verifica la contraseña e intenta nuevamente.")
  }
}

function toggleModalPassword() {
  const input = document.getElementById("modalPasswordInput")
  const icon = document.getElementById("modalEyeIcon")
  if (!input || !icon) return
  
  if (input.type === "password") {
    input.type = "text"
    icon.innerHTML = '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>'
  } else {
    input.type = "password"
    icon.innerHTML = '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>'
  }
}

async function extractTextFromPDF(arrayBuffer) {
  try {
    const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise
    let fullText = ""

    // Leer todas las páginas del PDF
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i)
      const textContent = await page.getTextContent()
      const pageText = textContent.items.map((item) => item.str).join(" ")
      fullText += pageText + " "
    }

    return fullText
  } catch (error) {
    console.error("[v0] Error extracting PDF text:", error)
    return ""
  }
}

function findExpirationDate(text) {
  if (!text) return null

  // Patrones comunes para fechas de expiración en certificados
  const patterns = [
    // Español - variantes con acentos y sin acentos
    /(?:fecha\s*de\s*(?:vencimiento|expiraci[oó]n|caducidad)|v[áa]lido\s*hasta|v[áa]lido\s*desde|expira|caduca|vence|vigente\s*hasta)\s*[:-]?\s*(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/gi,
    /(?:fecha\s*de\s*(?:vencimiento|expiraci[oó]n|caducidad)|v[áa]lido\s*hasta|v[áa]lido\s*desde|expira|caduca|vence|vigente\s*hasta)\s*[:-]?\s*(\d{2,4})[/\-.](\d{1,2})[/\-.](\d{1,2})/gi,
    // Inglés
    /(?:expiration\s*date|valid\s*until|expires|expiry)\s*[:-]?\s*(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/gi,
    /(?:expiration\s*date|valid\s*until|expires|expiry)\s*[:-]?\s*(\d{2,4})[/\-.](\d{1,2})[/\-.](\d{1,2})/gi,
    // Formato con mes en texto
    /(?:fecha\s*de\s*(?:vencimiento|expiraci[oó]n)|expira(?:tion)?|v[aá]lido\s*hasta)\s*[:-]?\s*(\d{1,2})\s*(?:de\s*)?(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\s*(?:de\s*)?(\d{2,4})/gi,
    /(?:fecha\s*de\s*(?:vencimiento|expiraci[oó]n)|expira(?:tion)?|v[aá]lido\s*hasta)\s*[:-]?\s*(january|february|march|april|may|june|july|august|september|october|november|december)\s*(\d{1,2}),?\s*(\d{2,4})/gi,
    // Buscar patrones genéricos de fecha cerca de palabras clave
    /(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?=\s*(?:\(?\s*(?:vencimiento|expiraci|caducidad|expiration|expiry)))/gi,
  ]

  const monthMap = {
    enero: "01",
    febrero: "02",
    marzo: "03",
    abril: "04",
    mayo: "05",
    junio: "06",
    julio: "07",
    agosto: "08",
    septiembre: "09",
    octubre: "10",
    noviembre: "11",
    diciembre: "12",
    january: "01",
    february: "02",
    march: "03",
    april: "04",
    may: "05",
    june: "06",
    july: "07",
    august: "08",
    september: "09",
    october: "10",
    november: "11",
    december: "12",
  }

  for (const pattern of patterns) {
    const match = pattern.exec(text)
    if (match) {
      let day, month, year

      // Detectar si es formato con mes en texto
      const monthName = match[2]?.toLowerCase()
      if (monthMap[monthName]) {
        day = match[1].padStart(2, "0")
        month = monthMap[monthName]
        year = match[3]
      } else {
        // Formato numérico - intentar detectar orden
        const part1 = Number.parseInt(match[1])
        const part2 = Number.parseInt(match[2])
        const part3 = Number.parseInt(match[3])

        if (part1 > 31) {
          // Formato YYYY-MM-DD
          year = match[1]
          month = match[2].padStart(2, "0")
          day = match[3].padStart(2, "0")
        } else if (part3 > 31 || match[3].length === 4) {
          // Formato DD-MM-YYYY o MM-DD-YYYY
          if (part1 > 12) {
            day = match[1].padStart(2, "0")
            month = match[2].padStart(2, "0")
          } else if (part2 > 12) {
            month = match[1].padStart(2, "0")
            day = match[2].padStart(2, "0")
          } else {
            // Asumir DD-MM-YYYY para países hispanohablantes
            day = match[1].padStart(2, "0")
            month = match[2].padStart(2, "0")
          }
          year = match[3]
        } else {
          continue
        }
      }

      // Normalizar año de 2 dígitos
      if (year.length === 2) {
        year = Number.parseInt(year) > 50 ? "19" + year : "20" + year
      }

      // Validar fecha
      const dateStr = `${year}-${month}-${day}`
      const date = new Date(dateStr)
      if (!isNaN(date.getTime()) && date > new Date()) {
        return dateStr
      }
    }
    // Reset regex lastIndex
    pattern.lastIndex = 0
  }

  return null
}

function formatDateForDisplay(dateStr) {
  const date = new Date(dateStr + "T00:00:00")
  return date.toLocaleDateString("es-ES", { day: "2-digit", month: "long", year: "numeric" })
}

function clearFileSelection() {
  selectedFile = null
  selectedFileBase64 = null
  const fileInput = document.getElementById("pdfFileInput")
  const fileField = document.getElementById("file")
  const fileContent = document.getElementById("file_content")
  const fileInfo = document.getElementById("fileInfo")
  const dropZone = document.getElementById("dropZone")
  const extractedEl = document.getElementById("pdfExtracted")

  if (fileInput) fileInput.value = ""
  if (fileField) fileField.value = ""
  if (fileContent) fileContent.value = ""
  if (fileInfo) fileInfo.classList.add("hidden")
  if (dropZone) dropZone.classList.remove("hidden")
  if (extractedEl) {
    extractedEl.classList.add("hidden")
    extractedEl.classList.remove("text-yellow-600")
    extractedEl.classList.add("text-green-600")
  }

  // Limpiar mensajes de error si existen
  const errorMsg = document.querySelector(".error-message")
  if (errorMsg) errorMsg.remove()
}

// ============================================
// FUNCIONES DE API (SUPABASE)
// ============================================

async function fetchCertificates() {
  // Si Supabase no está configurado
  if (!window.CONFIG || window.CONFIG.SUPABASE_URL === "TU_SUPABASE_URL_AQUI") {
    console.log("[v0] Supabase not configured")
    certificates = []
    applyFilters()
    return
  }

  try {
    console.log("[v0] Fetching certificates from Supabase...")
    const response = await fetch(
      `${window.CONFIG.SUPABASE_URL}/rest/v1/${window.CONFIG.TABLE_NAME}?select=*&order=expiration_date.asc`,
      {
        headers: {
          apikey: window.CONFIG.SUPABASE_ANON_KEY,
          Authorization: `Bearer ${window.CONFIG.SUPABASE_ANON_KEY}`,
        },
      },
    )

    console.log("[v0] Response status:", response.status)

    if (!response.ok) {
      const errorText = await response.text()
      console.error("[v0] API Error:", errorText)
      throw new Error(`Error ${response.status}: ${errorText}`)
    }

    certificates = await response.json()
    console.log("[v0] Certificates loaded:", certificates.length)
    applyFilters()
  } catch (error) {
    console.error("[v0] Error fetching certificates:", error)
    showWarning("Error al cargar los certificados desde el servidor. Verifica tu conexión.")
    certificates = []
    applyFilters()
  }
}

async function createCertificate(data) {
  if (!window.CONFIG || window.CONFIG.SUPABASE_URL === "TU_SUPABASE_URL_AQUI") {
    // Modo demo: agregar localmente
    const newCert = { ...data, id: crypto.randomUUID(), created_at: new Date().toISOString() }
    certificates.push(newCert)
    applyFilters()
    return newCert
  }

  const response = await fetch(`${window.CONFIG.SUPABASE_URL}/rest/v1/${window.CONFIG.TABLE_NAME}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: window.CONFIG.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${window.CONFIG.SUPABASE_ANON_KEY}`,
      Prefer: "return=representation",
    },
    body: JSON.stringify(data),
  })

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(`Error al crear: ${errorText}`)
  }

  return response.json()
}

async function updateCertificate(id, data) {
  if (!window.CONFIG || window.CONFIG.SUPABASE_URL === "TU_SUPABASE_URL_AQUI") {
    // Modo demo: actualizar localmente
    const index = certificates.findIndex((c) => c.id === id)
    if (index !== -1) {
      certificates[index] = { ...certificates[index], ...data }
    }
    applyFilters()
    return certificates[index]
  }

  const response = await fetch(`${window.CONFIG.SUPABASE_URL}/rest/v1/${window.CONFIG.TABLE_NAME}?id=eq.${id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      apikey: window.CONFIG.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${window.CONFIG.SUPABASE_ANON_KEY}`,
      Prefer: "return=representation",
    },
    body: JSON.stringify(data),
  })

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(`Error al actualizar: ${errorText}`)
  }

  return response.json()
}

async function deleteCertificate(id) {
  if (!window.CONFIG || window.CONFIG.SUPABASE_URL === "TU_SUPABASE_URL_AQUI") {
    // Modo demo: eliminar localmente
    certificates = certificates.filter((c) => c.id !== id)
    applyFilters()
    return
  }

  const response = await fetch(`${window.CONFIG.SUPABASE_URL}/rest/v1/${window.CONFIG.TABLE_NAME}?id=eq.${id}`, {
    method: "DELETE",
    headers: {
      apikey: window.CONFIG.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${window.CONFIG.SUPABASE_ANON_KEY}`,
    },
  })

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(`Error al eliminar: ${errorText}`)
  }
}

// ============================================
// FUNCIONES DE FILTRADO Y PAGINACIÓN
// ============================================

function applyFilters() {
  const searchTerm = document.getElementById("searchInput").value.toLowerCase()

  filteredCertificates = certificates.filter((cert) => {
    // Filtro de búsqueda
    const matchesSearch =
      !searchTerm ||
      (cert.signer_owner && cert.signer_owner.toLowerCase().includes(searchTerm)) ||
      (cert.business_company && cert.business_company.toLowerCase().includes(searchTerm)) ||
      (cert.file && cert.file.toLowerCase().includes(searchTerm))

    // Filtro de estado
    const estado = calcularEstado(cert.expiration_date)
    const matchesFilter = currentFilter === "all" || estado.status === currentFilter

    return matchesSearch && matchesFilter
  })

  currentPage = 1
  renderTable()
  updateResultCount()
}

function setFilter(filter) {
  currentFilter = filter

  // Actualizar estilos de botones
  document.querySelectorAll("[id^='filter-']").forEach((btn) => {
    btn.classList.remove("bg-gray-100", "text-gray-700")
    btn.classList.add("bg-white")
  })

  const activeBtn = document.getElementById(`filter-${filter}`)
  if (activeBtn) {
    activeBtn.classList.add("bg-gray-100", "text-gray-700")
    activeBtn.classList.remove("bg-white")
  }

  applyFilters()
}

function updateResultCount() {
  document.getElementById("resultCount").textContent = `${filteredCertificates.length} resultado(s)`
}

// ============================================
// FUNCIONES DE RENDERIZADO
// ============================================

function renderTable() {
  const tbody = document.getElementById("tableBody")
  const start = (currentPage - 1) * rowsPerPage
  const end = start + rowsPerPage
  const pageData = filteredCertificates.slice(start, end)

  if (pageData.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" class="px-4 py-12 text-center text-gray-500">
          <svg class="w-12 h-12 mx-auto mb-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
          </svg>
          <p>No se encontraron certificados</p>
        </td>
      </tr>
    `
  } else {
    tbody.innerHTML = pageData
      .map((cert) => {
        const estado = calcularEstado(cert.expiration_date)
        return `
        <tr class="hover:bg-gray-50 transition-colors">
          <td class="px-4 py-3 text-sm text-gray-700">${cert.type_entity || "-"}</td>
          <td class="px-4 py-3 text-sm font-medium text-gray-900">${cert.signer_owner || "-"}</td>
          <td class="px-4 py-3 text-sm text-gray-700">${cert.business_company || "-"}</td>
          <td class="px-4 py-3 text-sm text-gray-700">
            <span class="font-mono text-xs bg-gray-100 px-2 py-1 rounded">${cert.file || "-"}</span>
          </td>
          <td class="px-4 py-3">${getBadgeHTML(estado)}</td>
          <td class="px-4 py-3 text-sm text-gray-700">${formatDate(cert.expiration_date)}</td>
          <td class="px-4 py-3 text-sm text-gray-500">${formatDateTime(cert.created_at)}</td>
          <td class="px-4 py-3">
            <div class="flex items-center gap-1">
              <button onclick="viewDetail('${cert.id}')" class="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors" title="Ver detalles">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
              </button>
              <button onclick="openModal('${cert.id}')" class="p-1.5 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded transition-colors" title="Editar">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
              </button>
              <button onclick="openDeleteModal('${cert.id}')" class="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors" title="Eliminar">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
              </button>
            </div>
          </td>
        </tr>
      `
      })
      .join("")
  }

  updatePagination()
}

function updatePagination() {
  const total = filteredCertificates.length
  const start = (currentPage - 1) * rowsPerPage + 1
  const end = Math.min(currentPage * rowsPerPage, total)
  const totalPages = Math.ceil(total / rowsPerPage)

  document.getElementById("paginationInfo").textContent = total > 0 ? `${start}-${end} de ${total}` : "0 de 0"
  document.getElementById("prevBtn").disabled = currentPage === 1
  document.getElementById("nextBtn").disabled = currentPage >= totalPages
}

function prevPage() {
  if (currentPage > 1) {
    currentPage--
    renderTable()
  }
}

function nextPage() {
  const totalPages = Math.ceil(filteredCertificates.length / rowsPerPage)
  if (currentPage < totalPages) {
    currentPage++
    renderTable()
  }
}

function changeRowsPerPage() {
  rowsPerPage = Number.parseInt(document.getElementById("rowsPerPage").value)
  currentPage = 1
  renderTable()
}

// ============================================
// FUNCIONES DE MODALES
// ============================================

function openModal(id = null) {
  const modal = document.getElementById("modal")
  const title = document.getElementById("modalTitle")
  const form = document.getElementById("certificateForm")

  form.reset()
  clearFileSelection()

  if (id) {
    const cert = certificates.find((c) => c.id === id)
    if (cert) {
      title.textContent = "Editar Certificado"
      document.getElementById("recordId").value = cert.id
      document.getElementById("type_entity").value = cert.type_entity || ""
      document.getElementById("signer_owner").value = cert.signer_owner || ""
      document.getElementById("business_company").value = cert.business_company || ""
      document.getElementById("file").value = cert.file || ""
      document.getElementById("file_content").value = cert.file_content || ""

      const decryptedPassword = decryptPassword(cert.file_password)
      document.getElementById("file_password").value = decryptedPassword || ""

      document.getElementById("expiration_date").value = cert.expiration_date || ""

      // Si hay archivo, mostrar info
      if (cert.file) {
        document.getElementById("selectedFileName").textContent = cert.file
        document.getElementById("fileInfo").classList.remove("hidden")
      }
    }
  } else {
    title.textContent = "Nuevo Certificado"
    document.getElementById("recordId").value = ""
  }

  modal.classList.remove("hidden")
  modal.classList.add("flex")
}

function closeModal() {
  const modal = document.getElementById("modal")
  modal.classList.add("hidden")
  modal.classList.remove("flex")
  clearFileSelection()
}

function viewDetail(id) {
  const cert = certificates.find((c) => c.id === id)
  if (!cert) return

  const estado = calcularEstado(cert.expiration_date)
  const content = document.getElementById("detailContent")

  content.innerHTML = `
    <div class="space-y-4">
      <div class="flex justify-between items-start">
        <div>
          <p class="text-sm text-gray-500">Firmante</p>
          <p class="text-lg font-semibold text-gray-900">${cert.signer_owner || "-"}</p>
        </div>
        ${getBadgeHTML(estado)}
      </div>
      <div class="grid grid-cols-2 gap-4">
        <div>
          <p class="text-sm text-gray-500">Tipo de Entidad</p>
          <p class="font-medium text-gray-900">${cert.type_entity || "-"}</p>
        </div>
        <div>
          <p class="text-sm text-gray-500">Empresa</p>
          <p class="font-medium text-gray-900">${cert.business_company || "-"}</p>
        </div>
      </div>
      <div>
        <p class="text-sm text-gray-500">Archivo</p>
        <p class="font-mono text-sm bg-gray-100 px-2 py-1 rounded break-all">${cert.file || "-"}</p>
      </div>
      <div class="grid grid-cols-2 gap-4">
        <div>
          <p class="text-sm text-gray-500">Archivo Guardado</p>
          <p class="font-medium ${cert.file_content ? "text-green-600" : "text-red-500"}">${cert.file_content ? "✓ Sí" : "✗ No"}</p>
        </div>
        <div>
          <p class="text-sm text-gray-500">Contraseña</p>
          <p class="font-mono text-sm">${cert.file_password ? "••••••••" : "-"}</p>
        </div>
        <div>
          <p class="text-sm text-gray-500">Vencimiento</p>
          <p class="font-medium text-gray-900">${formatDate(cert.expiration_date)}</p>
          <p class="text-xs text-gray-500">${estado.texto || ""}</p>
        </div>
      </div>
      ${
        cert.file_content
          ? `
        <div class="pt-2">
          <button onclick="downloadPDF('${cert.id}')" class="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium">
            Descargar Archivo
          </button>
        </div>
      `
          : ""
      }
      <div class="pt-4 border-t border-gray-200">
        <p class="text-xs text-gray-400">Creado: ${formatDateTime(cert.created_at)}</p>
        <p class="text-xs text-gray-400">ID: ${cert.id}</p>
      </div>
    </div>
  `

  const modal = document.getElementById("detailModal")
  modal.classList.remove("hidden")
  modal.classList.add("flex")
}

function downloadPDF(id) {
  const cert = certificates.find((c) => c.id === id)
  if (!cert || !cert.file_content) {
    showWarning("No hay archivo guardado para este certificado")
    return
  }

  // Crear link de descarga
  const link = document.createElement("a")
  link.href = cert.file_content
  link.download = cert.file || "archivo"
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

function openDeleteModal(id) {
  deleteId = id
  const modal = document.getElementById("deleteModal")
  modal.classList.remove("hidden")
  modal.classList.add("flex")
}

function closeDeleteModal() {
  deleteId = null
  const modal = document.getElementById("deleteModal")
  modal.classList.add("hidden")
  modal.classList.remove("flex")
}

async function confirmDelete() {
  if (!deleteId) return

  try {
    await deleteCertificate(deleteId)
    await fetchCertificates()
    closeDeleteModal()
    showSuccess("✓ Certificado eliminado exitosamente")
  } catch (error) {
    console.error("[v0] Error deleting:", error)
    showError("Error al eliminar el certificado. Por favor intenta nuevamente.")
  }
}

// ============================================
// FUNCIONES DE NOTIFICACIONES
// ============================================

function showNotification(message, type = "success", duration = 4000) {
  const container = document.getElementById("notificationContainer")
  if (!container) return

  const notificationId = "notification-" + Date.now()
  
  // Colores y iconos según el tipo
  const styles = {
    success: {
      bg: "bg-green-50",
      border: "border-green-200",
      text: "text-green-800",
      iconBg: "bg-green-100",
      iconColor: "text-green-600",
      icon: `<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>`
    },
    error: {
      bg: "bg-red-50",
      border: "border-red-200",
      text: "text-red-800",
      iconBg: "bg-red-100",
      iconColor: "text-red-600",
      icon: `<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>`
    },
    warning: {
      bg: "bg-yellow-50",
      border: "border-yellow-200",
      text: "text-yellow-800",
      iconBg: "bg-yellow-100",
      iconColor: "text-yellow-600",
      icon: `<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>`
    },
    info: {
      bg: "bg-blue-50",
      border: "border-blue-200",
      text: "text-blue-800",
      iconBg: "bg-blue-100",
      iconColor: "text-blue-600",
      icon: `<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>`
    }
  }

  const style = styles[type] || styles.success

  const notification = document.createElement("div")
  notification.id = notificationId
  notification.className = `${style.bg} ${style.border} border rounded-lg shadow-lg p-4 min-w-80 max-w-md flex items-start gap-3 transform transition-all duration-300 ease-in-out translate-x-full opacity-0`
  
  notification.innerHTML = `
    <div class="${style.iconBg} ${style.iconColor} rounded-full p-1.5 flex-shrink-0">
      ${style.icon}
    </div>
    <div class="flex-1 min-w-0">
      <p class="${style.text} text-sm font-medium leading-5">${message}</p>
    </div>
    <button onclick="closeNotification('${notificationId}')" class="text-gray-400 hover:text-gray-600 flex-shrink-0">
      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
    </button>
  `

  container.appendChild(notification)

  // Animación de entrada
  setTimeout(() => {
    notification.classList.remove("translate-x-full", "opacity-0")
    notification.classList.add("translate-x-0", "opacity-100")
  }, 10)

  // Auto-cerrar después de la duración especificada
  if (duration > 0) {
    setTimeout(() => {
      closeNotification(notificationId)
    }, duration)
  }

  return notificationId
}

function closeNotification(notificationId) {
  const notification = document.getElementById(notificationId)
  if (!notification) return

  notification.classList.remove("translate-x-0", "opacity-100")
  notification.classList.add("translate-x-full", "opacity-0")

  setTimeout(() => {
    notification.remove()
  }, 300)
}

// Hacer la función accesible globalmente
window.closeNotification = closeNotification

// Funciones de conveniencia
function showSuccess(message, duration = 4000) {
  return showNotification(message, "success", duration)
}

function showError(message, duration = 5000) {
  return showNotification(message, "error", duration)
}

function showWarning(message, duration = 4000) {
  return showNotification(message, "warning", duration)
}

function showInfo(message, duration = 4000) {
  return showNotification(message, "info", duration)
}

// ============================================
// FUNCIONES DE GUARDADO
// ============================================

async function saveRecord(event) {
  event.preventDefault()

  const id = document.getElementById("recordId").value
  const rawPassword = document.getElementById("file_password").value

  const encryptedPassword = await encryptPassword(rawPassword)

  const data = {
    type_entity: document.getElementById("type_entity").value,
    signer_owner: document.getElementById("signer_owner").value,
    business_company: document.getElementById("business_company").value,
    file: document.getElementById("file").value,
    file_content: document.getElementById("file_content").value || null,
    file_password: encryptedPassword,
    expiration_date: document.getElementById("expiration_date").value,
  }

  try {
    if (id) {
      await updateCertificate(id, data)
      showSuccess("✓ Certificado actualizado exitosamente")
    } else {
      await createCertificate(data)
      showSuccess("✓ Certificado agregado exitosamente")
    }

    await fetchCertificates()
    closeModal()
  } catch (error) {
    console.error("[v0] Error saving:", error)
    showError("Error al guardar el certificado: " + error.message)
  }
}

// ============================================
// INICIALIZACIÓN
// ============================================

document.addEventListener("DOMContentLoaded", () => {
  console.log("[v0] Initializing app...")

  // Event listeners
  document.getElementById("searchInput").addEventListener("input", applyFilters)

  // Cerrar modales con Escape
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeModal()
      closeDetailModal()
      closeDeleteModal()
      closePasswordModal()
    }
  })

  // Cerrar modales al hacer clic fuera
  document.getElementById("modal").addEventListener("click", (e) => {
    if (e.target.id === "modal") closeModal()
  })
  document.getElementById("detailModal").addEventListener("click", (e) => {
    if (e.target.id === "detailModal") closeDetailModal()
  })
  document.getElementById("deleteModal").addEventListener("click", (e) => {
    if (e.target.id === "deleteModal") closeDeleteModal()
  })
  // Para el modal de contraseña, NO cerrar automáticamente al hacer clic fuera
  // Solo se cerrará cuando el usuario haga clic en Cancelar, Escape, o cuando se procese exitosamente
  // Esto evita que se cierre accidentalmente mientras el usuario llena otros campos

  // Inicializar drag & drop para archivos
  const dropZone = document.getElementById("dropZone")
  if (dropZone) {
    dropZone.addEventListener("click", () => {
      const fileInput = document.getElementById("pdfFileInput")
      if (fileInput) fileInput.click()
    })
    dropZone.addEventListener("dragover", (e) => {
      e.preventDefault()
      dropZone.classList.add("drag-over")
    })
    dropZone.addEventListener("dragleave", () => {
      dropZone.classList.remove("drag-over")
    })
    dropZone.addEventListener("drop", (e) => {
      e.preventDefault()
      dropZone.classList.remove("drag-over")
      const file = e.dataTransfer.files[0]
      if (file) processSelectedFile(file)
    })
  }

  // Cargar datos
  fetchCertificates()
  console.log("[v0] App initialization complete")
})

function showFileError(message) {
  const errorContainer = document.getElementById("errorContainer")
  const errorElement = document.createElement("div")
  errorElement.className = "error-message text-red-600 mt-2"
  errorElement.textContent = message
  errorContainer.appendChild(errorElement)
}

function closeDetailModal() {
  const modal = document.getElementById("detailModal")
  modal.classList.add("hidden")
  modal.classList.remove("flex")
}

window.pdfjsLib = window["pdfjs-dist/build/pdf"]

// ============================================
// GESTIÓN DE CERTIFICADOS P12
// Aplicación para administrar archivos P12
// ============================================

async function getEncryptionKey() {
  const encoder = new TextEncoder()
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(window.CONFIG.ENCRYPTION_KEY || "default-key-32-characters-long!!"),
    { name: "PBKDF2" },
    false,
    ["deriveBits", "deriveKey"],
  )

  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: encoder.encode("certificate-manager-salt"),
      iterations: 100000,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  )
}

async function encryptPassword(password) {
  if (!password) return null

  try {
    const key = await getEncryptionKey()
    const encoder = new TextEncoder()
    const iv = crypto.getRandomValues(new Uint8Array(12))

    const encryptedData = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, encoder.encode(password))

    // Combinar IV + datos encriptados y convertir a base64
    const combined = new Uint8Array(iv.length + encryptedData.byteLength)
    combined.set(iv)
    combined.set(new Uint8Array(encryptedData), iv.length)

    return btoa(String.fromCharCode(...combined))
  } catch (error) {
    console.error("[v0] Error encrypting password:", error)
    return password // Fallback: guardar sin encriptar
  }
}

async function decryptPassword(encryptedPassword) {
  if (!encryptedPassword) return null

  try {
    const key = await getEncryptionKey()
    const decoder = new TextDecoder()

    // Decodificar base64
    const combined = new Uint8Array(
      atob(encryptedPassword)
        .split("")
        .map((c) => c.charCodeAt(0)),
    )

    // Separar IV y datos encriptados
    const iv = combined.slice(0, 12)
    const encryptedData = combined.slice(12)

    const decryptedData = await crypto.subtle.decrypt({ name: "AES-GCM", iv: iv }, key, encryptedData)

    return decoder.decode(decryptedData)
  } catch (error) {
    console.error("[v0] Error decrypting password:", error)
    return encryptedPassword // Fallback: devolver tal cual (probablemente no estaba encriptado)
  }
}
