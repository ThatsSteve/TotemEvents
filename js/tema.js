// Tema: chiaro di serie; scuro solo se l'utente lo ha scelto. File a parte perché la pagina non ammette script in linea.
try { if (localStorage.getItem('totem-eventi-tema') === 'scuro') document.documentElement.dataset.tema = 'scuro'; } catch { /* tema di serie */ }
