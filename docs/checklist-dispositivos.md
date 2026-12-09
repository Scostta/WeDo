# Checklist en dispositivos reales

Lo automático (Playwright a 390×844, `axe` WCAG 2.1 AA, zonas táctiles ≥ 44 px, modo sin conexión) ya pasa en `pnpm e2e`. Esto es lo que **solo se puede comprobar en un móvil de verdad**. Hazlo sobre el despliegue en Vercel (HTTPS), con dos personas del mismo grupo y una en cada móvil.

Marca cada punto en los dos: **A** = Android (Chrome) · **i** = iPhone (Safari → app instalada).

## 1. Instalar y entrar
| | A | i |
|---|---|---|
| Se puede instalar: Chrome ofrece «Instalar aplicación»; en iPhone, Compartir → «Añadir a pantalla de inicio» | ☐ | ☐ |
| El icono se ve bien (en Android, la versión adaptativa no se recorta) y el nombre es «WeDo» | ☐ | ☐ |
| Se abre a pantalla completa, sin la barra del navegador, con la barra de estado del color de la app | ☐ | ☐ |
| Crear un grupo sin cuenta y compartirlo: «Compartir enlace» abre la hoja del sistema (WhatsApp, Gmail…); los botones WhatsApp y Email abren su app con el texto y el enlace | ☐ | ☐ |
| El enlace recibido por WhatsApp abre «¿Quién eres?» y al elegir tu nombre entras en el grupo | ☐ | ☐ |
| El QR (Grupo › Miembros › QR) se escanea con la cámara del otro móvil y abre el mismo enlace | ☐ | ☐ |
| iPhone: tras unirte en Safari salen los pasos para instalar y un código; en la app instalada, «Ya uso WeDo en otro dispositivo» + ese código entra con la misma cuenta | — | ☐ |
| Ajustes › «Abrir en otro dispositivo»: el QR o el código abren la cuenta en otro móvil u ordenador, y no sirven una segunda vez | ☐ | ☐ |
| Nada queda bajo la muesca ni bajo la barra de inicio; la barra inferior y las hojas respetan el borde | ☐ | ☐ |

## 2. Gestos
| | A | i |
|---|---|---|
| Mantener pulsada una tarea (≈ ¼ s) y arrastrarla a otra categoría; un toque normal no la arrastra y la lista se desplaza con normalidad | ☐ | ☐ |
| Timeline › Semana: arrastrar una tarea a otro día cambia la fecha y mantiene la hora | ☐ | ☐ |
| Mantener pulsado el **+** no abre el menú del sistema ni selecciona texto | ☐ | ☐ |
| El teclado no tapa el campo activo en las hojas (alta rápida, detalle, comentarios) | ☐ | ☐ |
| El selector de hora sale en formato 24 h con el móvil en español | ☐ | ☐ |

## 3. Voz
| | A | i |
|---|---|---|
| Tocar el micro de la alta rápida: pide permiso la primera vez y transcribe en español | ☐ | ☐ |
| Mantener pulsado **+**: escucha mientras se mantiene y termina al soltar | ☐ | ☐ |
| Si el dictado no funciona (sobre todo en iPhone instalada), el micro desaparece y se puede escribir | ☐ | ☐ |
| «Que Patricia compre pan mañana a las siete y que me avise media hora antes» → Patricia, mañana 19:00, aviso 30 min | ☐ | ☐ |

## 4. Avisos
| | A | i |
|---|---|---|
| iPhone **sin instalar**: Ajustes enseña los pasos para instalar y no pide permiso | — | ☐ |
| Ajustes › «Activar avisos»: el permiso solo aparece tras el toque; después pone «Avisos activados» | ☐ | ☐ |
| La otra persona te asigna una tarea: llega el push en menos de 1 minuto con la app cerrada | ☐ | ☐ |
| Tocar la notificación abre WeDo en esa tarea | ☐ | ☐ |
| Recordatorio: una tarea dentro de 10 min con aviso de 30 llega en el minuto siguiente | ☐ | ☐ |
| Horario silencioso que incluya la hora actual: el push no llega hasta que acaba; la campana sí lo muestra | ☐ | ☐ |
| Desactivar en Ajustes: dejan de llegar | ☐ | ☐ |

## 5. Tiempo real y sin conexión
| | A | i |
|---|---|---|
| Lo que marca la otra persona aparece sin recargar (lista, detalle, campana) | ☐ | ☐ |
| En modo avión: se ve la última lista, sale «Sin conexión · solo puedes consultar» y guardar avisa del error | ☐ | ☐ |
| Al volver la red, la franja desaparece y los datos se actualizan | ☐ | ☐ |
| Cerrar sesión y abrir sin red: no se ven las tareas de antes | ☐ | ☐ |

## 6. Accesibilidad (además de lo automático)
| | A | i |
|---|---|---|
| Con TalkBack / VoiceOver se puede: entrar, marcar una tarea como hecha, abrir el detalle, usar «Mover a…» en lugar de arrastrar | ☐ | ☐ |
| Con el texto del sistema al 130 % no se corta nada importante | ☐ | ☐ |
| Con «Reducir movimiento» activado, las ondas del micro no se animan | ☐ | ☐ |

Anota lo que falle con el modelo y la versión del sistema.
