# CEBEA Transporte y Servicios

Sitio web estático servido con Nginx y una API Node.js independiente para
enviar las consultas del formulario a `contacto@cebea.cl` por SMTP.

## Estructura

- `index.html`: contenido y estructura de la página.
- `assets/css/styles.css`: estilos.
- `assets/js/app.js`: navegación, animaciones y envío del formulario.
- `assets/images/`: camión del encabezado, favicon y logo para buscadores.
- `robots.txt` y `sitemap.xml`: directivas de rastreo y mapa del sitio.
- `api/`: endpoint de contacto, validación y envío SMTP.
- `nginx.conf`: publicación web y proxy privado a la API.

## Configuración SMTP

El envío requiere una cuenta/casilla y credenciales SMTP válidas del proveedor
que administra el correo de `cebea.cl`. La casilla destinataria está fijada en
`contacto@cebea.cl`; `MAIL_FROM` debe ser una dirección autorizada por el
proveedor SMTP. El alojamiento de la casilla y los registros DNS (MX, SPF y
DKIM) se configuran con el proveedor del dominio, no en esta aplicación.

1. Copia `.env.example` a `.env`.
2. Completa `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`,
   `SMTP_PASSWORD` y `MAIL_FROM` con los datos del proveedor. No compartas ni
   publiques el archivo `.env`.
3. Inicia los servicios:

```powershell
docker compose up -d
```

Abre [http://localhost:7070](http://localhost:7070). Si ese puerto está
ocupado, cambia `APP_PORT` en `.env`.

La API verifica el acceso SMTP al iniciar. Si la configuración o autenticación
falla, revisa los registros con:

```powershell
docker compose logs contact-api
```

### Iniciar el sitio sin Docker

Con Node.js 22.9 o superior y el archivo `.env` en la raíz del proyecto:

```powershell
cd api
npm ci
npm start
```

`npm start` carga automáticamente el archivo `.env` de la carpeta raíz. Las
variables ya definidas en el entorno tienen prioridad sobre las del archivo.
Abre [http://localhost:3000](http://localhost:3000) para usar el sitio y el
formulario; si configuras `PORT`, utiliza ese puerto. Si una contraseña
contiene `#`, colócala entre comillas en `.env`.

Para detener los servicios:

```powershell
docker compose down
```

## Pruebas

Con Node.js 22 o superior:

```powershell
cd api
npm ci
npm test
```

La prueba visual estática puede servirse con `py -m http.server 8000`, pero en
ese modo no se ejecuta la API y el formulario no envía correos.

## Despliegue

Copia el proyecto al servidor y configura allí el archivo `.env` con las
credenciales SMTP. Luego ejecuta:

```sh
docker compose up -d
```

Accede mediante `http://IP_DEL_SERVIDOR:7070` y permite el puerto TCP 7070 en
el firewall. Más adelante, configura el proxy inverso para que apunte al puerto
publicado. No publiques el servicio `contact-api` directamente.

Compose construye las imágenes si todavía no existen. Después de modificar los
archivos del proyecto, reconstruye las imágenes para aplicar los cambios:

```sh
docker compose up -d --build
```

## Google y buscadores

La URL canónica del sitio es `https://www.cebea.cl/`. Configura en el proxy
redirecciones permanentes desde HTTP y desde el dominio sin `www` hacia esa
URL. Después del despliegue, verifica la propiedad en Google Search Console y
envía `https://www.cebea.cl/sitemap.xml` desde la sección Sitemaps. Usa la
inspección de URL para solicitar el rastreo de la página principal.

El favicon está en `/assets/images/favicon.png` y el logo en
`/assets/images/logo-cebea.png`. Google decide cuándo rastrear, indexar y
mostrar la página y el favicon; estos cambios no garantizan una posición ni
aparición inmediata en los resultados.
