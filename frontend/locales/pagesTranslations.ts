const pagesDeBase = {
  common: {
    cancel: 'Abbrechen',
    close: 'Schließen',
    save: 'Speichern',
    add: 'Hinzufügen',
    delete: 'Löschen',
    edit: 'Bearbeiten',
    preview: 'Vorschau',
    settings: 'Einstellungen',
    search: 'Suchen',
    noData: 'Keine Daten vorhanden.',
    loading: 'Laden...',
    apply: 'Übernehmen',
    reset: 'Zurücksetzen',
  },
  designer: {
    title: 'Seiten-Designer',
    toolbox: 'Komponenten',
    properties: 'Eigenschaften',
    apiInspector: 'API-Inspektor',
    expectedParams: 'Erwartete Parameter',
  },
  view: {
    title: 'Seiten-Ansicht',
    noPageFound: 'Keine Seite gefunden.',
  },
  calendar: {
    today: 'Heute',
    month: 'Monat',
    week: 'Woche',
    day: 'Tag',
    agenda: 'Agenda',
    newEvent: 'Neuer Termin',
  },
  kanban: {
    addCard: 'Karte hinzufügen',
    addColumn: 'Spalte hinzufügen',
  },
  customComponents: {
    managerTitle: 'Custom Components Manager',
    designerTitle: 'Custom Component Designer',
  },
};

export const pagesDe = { pages: pagesDeBase };

export const pagesEn = {
  pages: {
    ...pagesDeBase,
    common: {
      cancel: 'Cancel',
      close: 'Close',
      save: 'Save',
      add: 'Add',
      delete: 'Delete',
      edit: 'Edit',
      preview: 'Preview',
      settings: 'Settings',
      search: 'Search',
      noData: 'No data available.',
      loading: 'Loading...',
      apply: 'Apply',
      reset: 'Reset',
    },
    designer: {
      title: 'Page Designer',
      toolbox: 'Components',
      properties: 'Properties',
      apiInspector: 'API Inspector',
      expectedParams: 'Expected Parameters',
    },
    view: {
      title: 'Page View',
      noPageFound: 'No page found.',
    },
    calendar: {
      today: 'Today',
      month: 'Month',
      week: 'Week',
      day: 'Day',
      agenda: 'Agenda',
      newEvent: 'New Event',
    },
    kanban: {
      addCard: 'Add Card',
      addColumn: 'Add Column',
    },
  },
};

export const pagesFr = {
  pages: {
    ...pagesEn.pages,
    common: {
      ...pagesEn.pages.common,
      cancel: 'Annuler',
      close: 'Fermer',
      save: 'Enregistrer',
      add: 'Ajouter',
      delete: 'Supprimer',
      edit: 'Modifier',
      preview: 'Aperçu',
      settings: 'Paramètres',
      search: 'Rechercher',
    },
  },
};

export const pagesIt = {
  pages: {
    ...pagesEn.pages,
    common: {
      ...pagesEn.pages.common,
      cancel: 'Annulla',
      close: 'Chiudi',
      save: 'Salva',
      add: 'Aggiungi',
      delete: 'Elimina',
      edit: 'Modifica',
      preview: 'Anteprima',
      settings: 'Impostazioni',
      search: 'Cerca',
    },
  },
};

export const pagesBs = {
  pages: {
    ...pagesEn.pages,
    common: {
      ...pagesEn.pages.common,
      cancel: 'Otkaži',
      close: 'Zatvori',
      save: 'Sačuvaj',
      add: 'Dodaj',
      delete: 'Obriši',
      edit: 'Uredi',
      preview: 'Pregled',
      settings: 'Postavke',
      search: 'Pretraži',
    },
  },
};

export const pagesNo = {
  pages: {
    ...pagesEn.pages,
    common: {
      ...pagesEn.pages.common,
      cancel: 'Avbryt',
      close: 'Lukk',
      save: 'Lagre',
      add: 'Legg til',
      delete: 'Slett',
      edit: 'Rediger',
      preview: 'Forhåndsvisning',
      settings: 'Innstillinger',
      search: 'Søk',
    },
  },
};
