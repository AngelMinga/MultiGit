# Changelog

## 0.25.4

- **Commit Checks sin falsos TODO**: un `TODO` dentro de una cadena (por ejemplo, una plantilla que tu
  código genera, `"""… {/* TODO: $component */} …"""`) ya no avisa antes del commit; los de comentarios
  (`// TODO`, `# TODO`) y el `TODO()` de Kotlin sí. Las marcas de conflicto y los secretos se siguen
  buscando también dentro de las cadenas. Reconoce JS/TS, Kotlin, Java, Swift, Scala, Groovy, Dart, Go,
  Rust, C/C++, C#, PHP, Python, Ruby y shell; en otros archivos avisa como antes.

## 0.25.3

- **Smart Checkout no pierde tus cambios en silencio**: si el checkout fallaba y además no se podían
  devolver tus cambios locales, solo se veía el primer error y los cambios se quedaban en un stash sin
  aviso. Ahora el mensaje dice en qué stash están.
- **Errores en el canal MultiGit**: cuando una vista no puede leer un repo (Changes, Ramas, Stashes, Git
  Log, Conflicts…) sigue mostrando lo demás, pero el motivo queda en *View → Output → MultiGit* en vez de
  perderse.
- **Alto contraste claro**: el resaltado del merge y del diff, sus fondos y las casillas de Changes usaban
  los colores del tema oscuro sobre fondo blanco; ahora usan los del tema claro.
- **Windows**: al generar el mensaje con Claude ya no se guardan editores de archivos de otra unidad
  (D:\ con el repo en C:\).
- **Merge…**: la lista de ramas se ordena por nombre.
- Las vistas del panel liberan sus suscripciones al recrearse (antes se acumulaban).

## 0.25.2

- **Scroll en Changes, Pull y la barra Proyecto**: con muchos archivos la lista de Changes no se podía
  desplazar (las filas de abajo quedaban cortadas); lo mismo con el formulario de Pull en una ventana baja
  y con los botones de la barra Proyecto en varias filas. Ahora las tres hacen scroll.
- **Changes siempre al día**: un cambio que llegaba mientras se leía el estado se perdía; ahora se hace una
  lectura más al terminar (solo una, sin acumular).

## 0.25.1

- **Menos trabajo durante los builds**: vscode.git avisa de un cambio tras cada lectura de estado, aunque
  nada haya cambiado, y la repite cada vez que se escribe un archivo en el workspace (un build de Flutter o
  Gradle escribe miles). MultiGit ahora solo relee el estado y refresca sus vistas cuando cambia de verdad
  (rama, commit, ↑/↓, refs, remotos, rebase/merge o archivos con cambios); si nada cambia, deja pasar un
  aviso como mucho cada minuto.

## 0.25.0

- **Diff de Changes como el de IntelliJ**: clic en un archivo abre la pestaña *Commit: <archivo>* con HEAD
  (🔒 hash y ruta) a la izquierda y *Current version* a la derecha, lado a lado y alineados; azul en
  líneas cambiadas, verde en añadidas, gris en borradas, rayado en el lado vacío y las palabras que
  cambian resaltadas. Una **casilla por bloque** para el commit parcial (la misma selección que *Select
  Changes*; con líneas sueltas elegidas sale "−") y otra junto a *Current version* para todos;
  *N differences, M included* arriba. ↑ ↓ (F7 / Shift+F7) entre cambios y, al pasar el último, al archivo
  siguiente; ← → (Alt+←/→) entre los archivos de Changes con *13/16 files*. » revierte un bloque (con
  deshacer en el editor), doble clic va a la línea, los tramos sin cambios se pliegan, y *Open in Editor*
  abre el diff de VS Code (editable). Se actualiza solo al guardar o al marcar en Changes.
  Ajuste `multigit.diffViewer` (`multigit` / `vscode`) para volver al diff de VS Code.

## 0.24.2

- Ventana de merge: colores mucho más suaves (un tinte sobre el fondo del editor), con el borde y una franja
  junto a los números para marcar cada bloque, como IntelliJ. En bloques grandes el color ya no tapa el
  código.

## 0.24.1

- Conflictos sin operación de git en curso (al volver a aplicar cambios con Smart Checkout, Unshelve o un
  stash): ahora también salen en la barra de estado (*Conflicts in …*) con el botón » *Resolve Conflicts…*.
  Al resolverlos, MultiGit ofrece borrar la copia que guardó el Smart Checkout en el stash.

## 0.24.0

- **Ventana de merge** más parecida a IntelliJ: bloques con fondo suave (rojo en conflictos, azul en
  cambios, verde si los dos lados hicieron lo mismo) y borde fino, sin rayado; iconos en la barra; » y ×
  juntos; título *Merge Revisions for <archivo>*.
- **Aviso de conflictos en el editor**, como IntelliJ: al abrir un archivo con conflictos sin resolver
  aparece arriba *File has unresolved merge conflicts · Resolve Conflicts… · Open Conflicts Window*, y un
  botón *Resolve Conflicts…* en la barra del editor.

## 0.23.1

- Git Log con tamaño ajustable, como IntelliJ: bordes arrastrables de los paneles de ramas y de detalle, y
  cabecera *Subject · Author · Date* para cambiar el ancho de las columnas (doble clic restablece). Los
  anchos se recuerdan.

## 0.23.0

- **Vista Changes nueva, como IntelliJ**: casillas grises sin marcar, azules marcadas y azules con "−"
  cuando solo hay una parte marcada (repo, carpeta, changelist o archivo con commit parcial de líneas),
  cuadrado del color de cada repo, iconos por tipo de archivo y nombre coloreado por estado. Mantiene todo
  lo de antes: clic → diff, Ctrl/Cmd+clic y Mayús+clic, espacio para marcar, flechas, menú contextual
  (con sus submenús), botones de fila, changelists y arrastrar archivos entre ellas.
- El número del icono de MultiGit va en la vista Repositorios (así se ve desde que arranca VS Code).

## 0.22.3

- El número del icono de MultiGit (archivos con cambios) se actualiza aunque el panel esté cerrado; antes
  había que abrirlo para verlo al día.

## 0.22.2

- README: título y descripción de cada captura.
- Publisher del Marketplace: `angelminga-multigit` (identificador `angelminga-multigit.multigit`).

## 0.22.1

- README en inglés (la versión en español está en `README.es.md`) con capturas.
- `multigit.favoriteBranches` tiene por defecto `["main", "develop"]`.

## 0.22.0

- **Annotate with Git Blame** propio, como IntelliJ: fecha y autor por bloque de líneas con color según la
  antigüedad, líneas sin commit, actualización al editar y, al pasar el ratón, Show in Git Log, Show Diff,
  Annotate Previous Revision y Copy hash. También con clic derecho en los números de línea.
- Git Log: **Cherry-Pick Selected Changes** y **Revert Selected Changes** con uno o varios archivos de un
  commit (Ctrl/Cmd+clic en el detalle).
- Textos que faltaba traducir (copiar hash, título del Reset, Reintentar de Claude) y ejemplos genéricos en
  la documentación.

## 0.21.0

- Vista **Shelf** (como IntelliJ), separada de Stashes: Unshelve, **Unshelve de archivos sueltos**
  (Ctrl/Cmd+clic; los aplicados se quitan del shelf), Rename Shelf… y Delete Shelf…, con diff de cada
  archivo. *Clear All Stashes* ya no borra los shelves.
- **Merge con cambios sin commit** (`--autostash`): se apartan y vuelven solos; con conflictos, al
  terminar o abortar el merge.
- Shelve de un archivo borrado con `git rm` ya no falla.

## 0.20.3

- Sección **Commit** baja: además de encoger la caja del mensaje, se ocultan enteras las filas menos
  importantes (primero Amend y el resumen, después la barra de arriba). Los botones Commit y Commit and
  Push… siempre se ven.

## 0.20.2

- Sección **Commit**: al hacerla más baja solo encoge la caja del mensaje; los botones Commit y Commit
  and Push… quedan siempre a la vista.

## 0.20.1

- El botón **Generar con Claude** indica quién genera el mensaje: con la extensión *Commit Messages for
  Claude Code* (0.2.0 o posterior) muestra la etiqueta **extensión** y su versión en el tooltip; sin
  ella, el tooltip dice que usa el generador integrado.

## 0.20.0

- **Generar con Claude** usa la extensión *Commit Messages for Claude Code* (0.2.0 o posterior) cuando
  está instalada, a través de su API; sin ella sigue funcionando con la copia interna.

## 0.19.0

- **Git Log con varios commits** (Ctrl/Cmd+clic y Mayús+clic): Copy hashes, Create Patch…, Cherry-pick
  y Revert de todos, **Compare Versions** y **Squash Commits…**, como IntelliJ.
- Commit: **Show Repository at Revision…**, **Open on GitHub / GitLab** y **Go to Parent / Child Commit**.
- Archivo del detalle (clic derecho): **Compare with Local**, **Open Repository Version**, **Get from
  Revision…**, Show History y Open on GitHub / GitLab.
- Tags: **Push Tag…** y **Delete Tag…** (local, o local y remoto) desde el Git Log y la vista Ramas.
- Filtro **Repo** con el color de cada proyecto y varios repos a la vez; elegir una rama ya no cambia
  ese filtro.

## 0.18.0

- **Changelists** como IntelliJ: listas con nombre dentro de Changes (New, Move to Another Changelist…
  con `F6` o arrastrando, Set Active, Edit con descripción y Delete). Los cambios nuevos van a la lista
  activa y solo los de la activa entran marcados en el commit; la descripción de la lista se propone
  como mensaje.
- **Patches**: *Create Patch…* (Changes y Git Log) a un archivo o al portapapeles, y *Apply Patch…* /
  *Apply Patch from Clipboard…* (también clic derecho en un `.patch`). Los patches de varios repos usan
  rutas desde la carpeta común, como IntelliJ, y cada archivo se aplica en su repo; si no encaja, merge
  a 3 bandas.
- **Opciones del commit** (⚙ en la caja de commit): autor, *Sign-off commit* y *Run Git hooks*.

## 0.17.0

- **Update Project como IntelliJ**: pregunta **Merge** o **Rebase** (o siempre uno, con el ajuste
  `multigit.update.method`) y al terminar ofrece **Ver actualizaciones**: la ventana *Update Info* con
  los commits que llegaron a cada repo y los archivos que cambiaron (doble clic → diff; doble clic en un
  commit → Git Log). *Update* de la rama actual usa el mismo método.
- **Git Log**, clic derecho en un commit de la rama actual: **Undo Commit…**, **Edit Commit Message…**,
  **Fixup…**, **Squash Into…**, **Drop Commit…** y **Push All up to Here…**, como IntelliJ. Avisan si el
  commit ya está subido y no exigen el working tree limpio (`--autostash`).
- Rama remota (vista Ramas, popup y Git Log): **Pull into Current Using Merge / Using Rebase**.
- El menú contextual del Git Log se desplaza si no cabe en el panel.

## 0.16.2

- Merge como en IntelliJ: **"Merge Selected into Current"** (vista Ramas, popup, Git Log) vuelve a hacer
  el merge **directamente**, sin preguntar. Las opciones (`--no-ff`, `--squash`, mensaje…) están en
  **Merge…** (menú ⋯ de Repositorios o paleta de comandos: eliges la rama y luego las opciones, como
  *Git → Merge…* de IntelliJ) y en *Merge en la actual con opciones…* del menú de una rama.

## 0.16.1

- **Push rechazado como IntelliJ**: si el remoto tiene commits que no tienes, el aviso ofrece **Merge**
  o **Rebase**: trae esos commits y vuelve a hacer push en el momento (antes había que cerrar el aviso y
  pulsar *Pull and Retry*). Si al traerlos hay conflictos, se resuelven en la ventana Conflictos.

## 0.16.0

- **Administrar remotos** (como *Manage Remotes* de IntelliJ; menú ⋯ de Repositorios, clic derecho en un
  repo o *MultiGit: Administrar remotos…*): ventana con cada repo y sus remotos con la URL. **＋** añade un
  remoto, **−** lo quita (con confirmación) y **✎** o doble clic cambia su nombre y URL. Además, **Añadir a
  todos los repositorios…** añade el mismo remoto a todos con una plantilla de URL (`{repo}` se cambia
  por el nombre de cada repo; se propone a partir de la URL de origin).

## 0.15.1

- Selector de opciones de merge: descripciones más claras junto a cada opción (`--no-ff`: crear siempre
  el commit de merge; `--ff-only`: solo si se puede avanzar sin commit de merge; `--squash`: traer los
  cambios en un solo bloque, sin commit; `--no-commit`: hacer el merge pero parar antes del commit).

## 0.15.0

- **Ventana de merge más completa, como IntelliJ**:
  - **Se resalta la palabra que cambia** dentro de cada línea (respecto al otro lado en los conflictos,
    o a la base en los cambios de un solo lado).
  - **El Resultado se edita entero**, también en los tramos sin cambios (los plegados, al desplegarlos).
  - **Varita "Resolver conflictos simples"**: resuelve sola los conflictos en los que cada lado cambió
    palabras distintas de las mismas líneas (p. ej. uno renombra una variable y el otro cambia el valor).
    Los bloques reescritos por un lado se dejan para resolver a mano.
- **Opciones de merge** al hacer *Merge*: `--no-ff`, `--ff-only`, `--squash`, `--no-commit` y mensaje
  propio (Enter sin marcar nada = merge normal; se recuerdan durante la sesión).

## 0.14.0

- **Merge, pull, update y rebase siguen tras un conflicto**: si un repo queda con conflictos, se
  sigue con los demás y al final un aviso ofrece resolverlos todos juntos en la ventana Conflictos
  (antes se paraba en el primero y los siguientes quedaban sin hacer).
- **Smart Checkout también en *Nueva rama desde…* (al cambiar a ella) y en *Alinear***. *Checkout and
  Rebase* y *Rebase onto* ya no exigen el repo limpio: usan `git rebase --autostash`. El pull también
  usa `--autostash`.
- Si una parte de la extensión no se puede cargar, las demás siguen funcionando y se avisa con
  **Recargar la ventana** (antes fallaba todo).

## 0.13.0

- **Ventana de merge con colores de sintaxis**, como el editor: palabras clave, cadenas, números,
  comentarios, tipos y funciones con la paleta de VS Code (Dark+ en temas oscuros, Light+ en claros).
  La columna Resultado se sigue editando con los colores. TypeScript/JavaScript, JSON, CSS/SCSS,
  HTML/XML, Java, Kotlin, Python, YAML, Markdown, SQL, Bash, Dart, Go, C#, PHP y Swift. Los archivos
  muy grandes (más de ~400 KB) se muestran sin colores para que no vaya lento.

## 0.12.2

- **Push Commits como IntelliJ**: a la derecha, los archivos como **árbol** (repo → carpetas con su
  número de archivos) y, al elegir un commit, debajo su **mensaje completo** (asunto en negrita) con hash,
  autor, email y fecha. En el Git Log, el asunto del mensaje también va en negrita y el cuerpo normal.

## 0.12.1

- Barra de estado como IntelliJ: junto a "MERGE en curso…" aparecen **»** (verde: abre la ventana
  Conflictos si quedan conflictos, o continúa la operación si no) y **■** (rojo: abortar, con
  confirmación). También como comandos: *Resolver conflictos / Continuar la operación* y *Abortar la operación*.

## 0.12.0

- **Diálogos flotantes como IntelliJ**: Conflictos, Merge, Push, Pull, Rebase interactivo, Rollback y
  Elegir líneas se abren en su **propia ventana** (compacta, sin barras) en vez de como pestaña del
  editor. `multigit.dialogs: tab` vuelve a las pestañas y `multigit.dialogsAlwaysOnTop` los mantiene
  siempre delante.

## 0.11.0

- **Ventana de merge propia, como "Merge Revisions" de IntelliJ**: *Cambios de tu rama* | **Resultado**
  (editable) | *Cambios de la rama que entra*, alineadas por bloques, con **»** / **«** para pasar cada
  cambio al resultado y **✕** para descartarlo (si se aplican los dos lados de un conflicto, se
  combinan). Conflictos en rojo y cambios de un lado en azul; los tramos largos sin cambios se pliegan.
  Barra con conflicto anterior / siguiente (**Shift+F7** / **F7**), *Aplicar cambios sin conflicto:
  Izquierda / Todos / Derecha* y el contador de cambios y conflictos. Abajo, **Aceptar izquierda /
  derecha**, **Guardar y cerrar** y **Aplicar cambios** (avisa con *Cambios sin procesar* si queda algo).
  Se abre desde la ventana Conflicts, Changes y los avisos de conflicto. `multigit.mergeTool: vscode`
  vuelve al merge editor de VS Code (que se sigue usando para binarios y archivos borrados en un lado).

## 0.10.3

- Ventana Conflicts como IntelliJ al terminar: los archivos resueltos quedan en una sección
  **Resueltos** con ✓ y cuántos bloques tenían (`17/17`), arriba aparece **"Todos los conflictos están
  resueltos"** y el botón principal pasa a **Aceptar y terminar** (continúa el merge o rebase).

## 0.10.2

- **Botones del merge editor como IntelliJ** (barra superior, solo en el merge editor): conflicto
  anterior / siguiente (**Shift+F7** / **F7**), **Aceptar izquierda** / **Aceptar derecha** (todos los
  cambios de ese lado), **Resolver conflictos simples** (varita: combina los dos lados donde se puede),
  **Restablecer el resultado** y **Aplicar cambios** (Complete Merge).

## 0.10.1

- El merge editor se abre en **columnas** como IntelliJ: Incoming | **Result** | Current, con el
  resultado en el centro (`multigit.mergeEditorLayout`: `columns`, `mixed` o `keep`).

## 0.10.0

- **Diálogo Conflicts como IntelliJ**: tras un pull, merge, rebase, cherry-pick o Smart Checkout con
  conflictos, *Resolver conflictos* abre una ventana con los archivos en conflicto de **todos los
  repos**, cada uno con "Merge de la rama X en la rama Y" y las columnas **Tuyos (rama)** / **Otros
  (rama)** con el estado de cada lado (Modificado, Añadido, Eliminado) y cuántos bloques en conflicto
  quedan. Al pasar el ratón, **Aceptar** en cada lado; con varios elegidos (Ctrl/⌘ + clic), *Aceptar los
  tuyos / los otros* en lote. Doble clic o **Resolver a mano** → merge editor de 3 paneles. **Terminar**
  continúa el merge/rebase cuando ya no queda ninguno. También con el comando *Resolver conflictos…*.

## 0.9.7

- Git Log: los menús contextuales (de commit y de rama) y el menú ⋮ se cierran al pulsar fuera, también
  fuera del panel, con Escape, al desplazar o al cambiar el tamaño. Antes se quedaban abiertos.

## 0.9.6

- Git Log: clic derecho en **HEAD (rama actual)** abre su menú, como IntelliJ: New Branch from
  Current…, Show Diff with Working Tree, Update, Push…, Create Pull Requests…, Rename… y Navigate. Si los
  repos están en ramas distintas, cada acción usa la rama actual de cada repo. En el árbol de ramas ya
  no sale el menú Cut/Copy/Paste del navegador (salvo en el buscador).

## 0.9.5

- Menús ⋯ de Ramas y Changes: las opciones activas se ven con **✓** en el propio texto (On Single
  Click, Group by…, Show Tags, Show Ignored Files). Los menús nativos de macOS no dibujaban el ✓.

## 0.9.4

- Git Log: en el detalle de un merge, los grupos de archivos (y sus carpetas) empiezan plegados; se
  abren con un clic. El contador de archivos ya no se parte en dos líneas.

## 0.9.3

- **Detalle del commit en el Git Log como IntelliJ**: los archivos como árbol de carpetas (las cadenas
  de una sola carpeta se juntan, con el número de archivos) y, en los **merges**, tres grupos:
  *Cambiado en el merge*, *Cambios respecto a* cada padre (doble clic → diff contra ese padre). Debajo,
  mensaje, hash, autor con email, fecha, refs y **En N rama(s)**.

## 0.9.2

- **Pull como IntelliJ**: un solo diálogo `[repositorio ▾] git pull [remote ▾] [rama ▾]` con el modo
  (Merge / Rebase / --ff-only). La rama se elige en una lista con búsqueda (upstream y en cuántos
  repos existe); con *Todos los repositorios* se puede usar el upstream de cada repo. Reemplaza los
  pasos encadenados.

## 0.9.1

- **Push Commits como IntelliJ**: cada repo con sus commits debajo, en el mismo árbol (desplegados
  si tiene alguno), `↑N` o *sin commits* en cada fila, y los repos sin nada que subir atenuados. Clic
  en un repo → todos los archivos de sus commits; clic en un commit → los suyos; doble clic → diff.
  Botón **Solo con commits** para marcar solo los repos que tienen algo que subir.

## 0.9.0

- **Smart Checkout** (como IntelliJ): si el checkout sobrescribiría cambios locales, se detecta en
  todos los repos antes de tocar ninguno y se ofrece **Smart Checkout** (stash → checkout → aplicar;
  los conflictos van al merge editor y el stash queda como copia), **Force Checkout** o cancelar.
  Antes el checkout fallaba en ese repo y quedaba a medias en los demás.

## 0.8.1

- Git Log: clic derecho en una rama o tag del árbol de la izquierda abre el mismo menú que la vista
  Ramas (Checkout, New Branch, Compare, Merge, Rebase, Push, Rename, Delete…), en vez del menú
  Cut/Copy/Paste del navegador.

## 0.8.0

- **Pull requests multi-repo** (*Crear pull requests…*): un PR por repo hacia la misma rama destino;
  en GitHub se crea por la API con la cuenta de VS Code, en GitLab, Bitbucket y Azure DevOps se abre
  la página de creación con todo puesto.
- **Rebase interactivo** desde el Git Log (*Interactively rebase from here…*): Pick, Reword, Squash,
  Fixup, Drop y reordenar, sin editor de por medio.
- **Comparar ramas por archivos**: *Compare Files with Current* abre la vista *Comparar* con los
  archivos distintos entre otra rama y la actual, por repo; clic → diff.
- **Grupos de repos**: con un grupo activo (botón de filtro en Repositorios), todas las vistas y
  operaciones trabajan solo con sus repos. Se definen en `multigit.repoGroups` o con *Nuevo grupo…*.
- **Comprobaciones antes del commit**: problemas de VS Code, `TODO`/`FIXME` nuevos, marcas de
  conflicto, posibles secretos y archivos grandes en lo que va al commit (en los parciales, solo las
  líneas elegidas). Si hay algo: **Revisar** o **Commit igualmente** (`multigit.commitChecks.*`).

## 0.7.0

- **Commit parcial por hunks o líneas**: *Select Changes to Commit…* en un archivo modificado abre su
  diff con casillas por cambio y por línea. Solo lo marcado entra en el commit (se arma en un índice
  temporal: el working tree no se toca y lo no elegido queda sin commit). Si el archivo cambia después
  de elegir, el commit se bloquea hasta volver a elegir.

## 0.6.0

- **Historial de mensajes de commit** (botón en la caja, `Ctrl+M` o *Commit Message History…*): los
  últimos mensajes usados en MultiGit y tus commits recientes en los repos.
- **Ticket de la rama** en el mensaje: `feature/ABC-123-login` → la caja vacía empieza con `ABC-123 `
  y los mensajes de *Generar con Claude* lo incluyen. Plantilla y patrón configurables
  (`multigit.commit.ticketTemplate`, `multigit.commit.ticketPattern`).
- Faltaban dos traducciones al español en el diálogo de Pull.

## 0.5.0

- Vista **Stashes**: los stashes de todos los repos, agrupando los que se crearon juntos en varios
  repos. **Stash Changes…** en varios repos con un mismo mensaje (opcional: archivos sin versionar,
  *Keep index*), **Apply**, **Pop**, **Unstash as Branch…**, **Drop…** y **Clear All Stashes…**; diff de
  cada archivo del stash (también de los sin versionar).

## 0.4.0

- **Multi-idioma**: toda la interfaz (mensajes, diálogos, árboles, barra de estado, Git Log, Push,
  Commit, Rollback y toolbar) en **inglés** por defecto y **español** según el idioma de VS Code.
  Las fechas del Git Log usan el formato del idioma activo.
- Las traducciones de *Generar con Claude* pasan al bundle común (`l10n/`).

## 0.3.2

- Menús, comandos y ajustes en **inglés y español** según el idioma de VS Code (`package.nls`).
- Corrige el submenú **Group By** del menú ⋯ de Changes, que VS Code descartaba por estar repetido.
- Menos consumo en repos grandes: los repos que no abrió la extensión Git ya no se vigilan con
  `**/*`, solo `.git` y los archivos que VS Code guarda, crea, borra o renombra.
- Interno: `extension.ts` dividido por área, tests dentro de VS Code real (e2e) y CI en Linux,
  macOS y Windows.

## 0.3.1

- Corrige la vista Repositorios: el repo en una rama distinta a la mayoría (`≠`) no se mostraba.

## 0.3.0

- **Credenciales**: askpass propio. MultiGit pide en VS Code el usuario, token, passphrase SSH o la
  confirmación del host cuando git los necesita (antes fetch/pull/push fallaban), una sola vez para
  todos los repos.
- **Operaciones a medias**: aviso en la barra de estado y en Repositorios con Resolve Conflicts,
  Continue, Skip y Abort, por repo o en todos.
- **Ramas desalineadas**: aviso `⎇ rama ⚠N`, marca `≠` en Repositorios y acción **Alinear** en el
  popup de ramas (`multigit.warnBranchMismatch`).
- **Rollback Changes** como diálogo de IntelliJ: árbol repo → carpetas → archivos con casillas,
  contador, *Delete local copies of added files* y diff con doble clic.
- Submenú **Add to .gitignore ›** en Changes y contadores **↑/↓** en las ramas (vista Ramas y Git Log).
- **CI y releases**: workflows de GitHub Actions (tests en Linux y macOS, empaquetado) y publicación
  por tag en Marketplace, Open VSX y GitHub Releases.

## 0.2.5

- Changes: **Group By ›** en el menú ⋯ (además del botón ☰) con **Directory**, **Repository** y
  **Module** (carpeta con `package.json`, `pubspec.yaml`, `build.gradle`…), combinables en el orden
  Repository → Module → Directory, como IntelliJ.
- **Show Ignored Files**: sección *Ignored Files* (carpetas ignoradas como una sola entrada, sin
  checkbox; clic → mostrar en el Explorer).

## 0.2.4

- Vista **Ramas** (barra lateral): menú ⋯ como IntelliJ con **On Single Click** (Show Actions /
  Update Branch Filter / Navigate Log to Branch Head), **Group by Directory**, **Group by Repository**
  y **Show Tags**. Las opciones se recuerdan.
- Tags en la vista Ramas, con sus acciones (Checkout, Show in Git Log, Navigate Log to Tag, Compare).

## 0.2.3

- Git Log: menú ⋮ en el árbol de ramas como IntelliJ: **On Single Click** (Update Branch Filter /
  Navigate Log to Branch Head), Group by Directory, Group by Repository y **Show Tags**. Las opciones
  se recuerdan.
- Navigate Log to Branch Head: selecciona y desplaza hasta el último commit de la rama o tag (carga
  más páginas si hace falta), sin filtrar el log.
- Sección Tags en el árbol de ramas; clic en un tag filtra o navega igual que una rama.

## 0.2.2

- Submenú **Git (MultiGit)** en el Explorer, el editor y Changes, como IntelliJ: Commit File…, Add,
  Annotate with Git Blame, Show Diff, Compare with Revision…, Compare with Branch or Tag…,
  **Show History**, Show Current Revision, Rollback…, Push…, Pull… y Branches….
- **Show History**: Git Log del archivo (en HEAD, siguiendo renombres); al elegir un commit se abre
  el diff de ese archivo.
- Submenú **Local History** (el historial local de VS Code): Show History…, Show Project History…
  y Put Label….

## 0.2.1

- Clic derecho en Changes como IntelliJ: Commit File/Directory…, Rollback… (⌥⌘Z), Show Diff (⌘D),
  Open File, Delete… (a la papelera), Add to VCS (⌥⌘A), .git/info/exclude, Add to .gitignore,
  Copy as Patch to Clipboard, Shelve Changes…, Refresh y submenú Git (Push, Pull, Fetch, Branches,
  New Branch, Show Git Log).
- Selección múltiple en Changes.

## 0.2.0

- **Generar con Claude** en la caja Commit: mensaje Conventional Commits a partir de los archivos
  marcados de todos los repos, con el CLI de Claude Code (streaming, otra propuesta al volver a
  pulsar, cancelar). Reutiliza los módulos de *Commit Messages for Claude Code* y su configuración.
- Configuración `multigit.claude.*`.

## 0.1.5

- La vista **Proyecto** (botones de proyecto y rama) pasa al Explorer, junto al árbol de archivos.

## 0.1.4

- Botón ⎇ en la barra del Explorer: acceso directo al popup de ramas.

## 0.1.3

- Vista **Proyecto** al principio del panel MultiGit con los botones de IntelliJ: `[B] proyecto ⌄` (proyectos recientes) y `⎇ rama ⌄` (popup de ramas), más una línea de resumen que abre el Git Log.

## 0.1.2

- Clic derecho en una rama (vista Ramas) con el menú de IntelliJ: Checkout, New Branch from, Checkout and Rebase onto Current, Compare with Current, Show Diff with Working Tree, Rebase, Merge, New Worktree, Update, Push…, Rename… (F2), Delete y Show in Git Log.
- Nueva acción *Show Diff with Working Tree* (también en el popup).

## 0.1.1

- Popup de ramas al estilo IntelliJ: acciones con sus atajos, New Worktree…, repos con su cuadrado de color y la rama con ›, rama actual primero con 🏷 y tracking (`origin/develop`), remotas agrupadas por remote.
- Barra de estado: nombre del proyecto (abre los recientes) junto a la rama, al principio a la izquierda.

## 0.1.0

Primera versión completa (Fases 0 a 8 de PLAN.md).

- Configuración: `multigit.ignoredRepos` y `multigit.confirmCheckoutWithChanges`, además de
  profundidad de búsqueda, ramas favoritas y auto-fetch.
- Atajos estilo IntelliJ (`⌘K` commit, `⌘⇧K` push, `⌘T` update project) activos con el foco en
  MultiGit, y `⌘⇧⌥B` para el popup de ramas.
- Comando *Update Project*, ícono y metadatos para el Marketplace, README completo.

## 0.0.14

- Grafo: las aristas largas se cortan con flechas ↓/↑ como en IntelliJ (más de 30 commits del repo o 120 filas), máximo 16 carriles.
- Etiquetas de ramas compactas a la derecha del mensaje (primera + "+N"); el mensaje siempre visible.

## 0.0.13

- Fase 7: grafo de commits en el Git Log (algoritmo propio de carriles, merges, ramas paralelas y octopus; colores por rama; un SVG por fila compatible con la virtualización).

## 0.0.12

- Git Log al estilo IntelliJ: etiquetas a la derecha, autor en negrita, fechas "Hoy 08:51" / "20/10/26, 12:04", commits fuera de la rama actual atenuados y buscador de ramas.

## 0.0.11

- Changes y Commit dentro del panel MultiGit; Agrupar por Repositorio/Directorio combinables.
- Fase 6: Git Log combinado en el panel inferior (ramas, filtros, lista virtualizada de 300 en 300, detalle y menú contextual).

## 0.0.8

- Fase 5: vista Changes con checkboxes (por repo o por directorio), caja de Commit con Amend y Commit and Push…, Rollback con confirmación y Shelve/Unshelve.

## 0.0.7

- Fase 4: diálogo de Pull (repositorio → remote → rama → merge/rebase/--ff-only) y resolución de conflictos con el merge editor.
- Los resúmenes de merge/rebase/pull indican los archivos en conflicto.

## 0.0.4

- Vista de árbol **Ramas** (Local / Remote), agrupada por repositorio o por rama.
- Fase 3: diálogo **Push Commits** en webview: New, Edit all targets, Push tags, Force push (with lease), resumen por repo y Pull y reintentar.

## 0.0.3

- Fase 2: popup de ramas multi-repo (ramas comunes, favoritas, checkout, new branch, merge, rebase, compare, worktree, update, push, rename y delete) con preflight y resumen.
- Los repos con color 11 pasan de marrón a gris azulado.

## 0.0.1

- Fase 0: esqueleto de la extensión, detección de repos y Output channel.
- Fase 1: vista Repositorios con ↑/↓ y badge de cambios, barra de estado, auto-refresh y auto-fetch.
