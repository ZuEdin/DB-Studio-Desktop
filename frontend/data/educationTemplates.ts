import type { Relationship, Table } from '../types/index';

export interface EducationProjectTemplate {
  id: 'edu_01_bibliothek' | 'edu_02_werkzeugvermietung' | 'edu_03_schulverwaltung';
  name: string;
  dbspFileName: string;
  titleDe: string;
  titleEn: string;
  subtitleDe: string;
  subtitleEn: string;
  badgeDe: string;
  badgeEn: string;
  accent: 'emerald' | 'amber' | 'sky';
  tables: Table[];
  relationships: Relationship[];
}

export const EDUCATION_PROJECT_TEMPLATES: EducationProjectTemplate[] = [
  {
    id: 'edu_01_bibliothek',
    name: 'Uebung_01_Bibliothek',
    dbspFileName: '01_bibliothek.dbsp',
    titleDe: 'Übung 1: Bibliothek',
    titleEn: 'Exercise 1: Library',
    subtitleDe: 'Bücher, Leser & Ausleihen (1:N)',
    subtitleEn: 'Books, Readers & Loans (1:N)',
    badgeDe: 'EINSTIEG · .dbsp v2.0',
    badgeEn: 'BEGINNER · .dbsp v2.0',
    accent: 'emerald',
    tables: [
      {
        id: 't_buecher',
        name: 'buecher',
        fields: [
          { id: 'f_b_id', name: 'id', type: 'INTEGER', isPrimaryKey: true, isAutoIncrement: true },
          { id: 'f_b_isbn', name: 'isbn', type: 'VARCHAR', length: 20, allowNull: false, isUnique: true },
          { id: 'f_b_titel', name: 'titel', type: 'VARCHAR', length: 150, allowNull: false },
          { id: 'f_b_autor', name: 'autor', type: 'VARCHAR', length: 120, allowNull: false },
        ],
        data: [
          { id: 1, isbn: '978-3-8362-8745-6', titel: 'Relationale Datenbanken kompakt', autor: 'M. Steiner' },
          { id: 2, isbn: '978-3-446-47000-1', titel: 'SQL in der Praxis', autor: 'K. Weber' },
        ],
      },
      {
        id: 't_leser',
        name: 'leser',
        fields: [
          { id: 'f_l_id', name: 'id', type: 'INTEGER', isPrimaryKey: true, isAutoIncrement: true },
          { id: 'f_l_name', name: 'nachname', type: 'VARCHAR', length: 80, allowNull: false },
          { id: 'f_l_vorname', name: 'vorname', type: 'VARCHAR', length: 80, allowNull: false },
          { id: 'f_l_klasse', name: 'klasse', type: 'VARCHAR', length: 20 },
        ],
        data: [
          { id: 1, nachname: 'Gruber', vorname: 'Lukas', klasse: '3AHIT' },
          { id: 2, nachname: 'Moser', vorname: 'Hannah', klasse: '3AHIT' },
        ],
      },
      {
        id: 't_ausleihen',
        name: 'ausleihen',
        fields: [
          { id: 'f_a_id', name: 'id', type: 'INTEGER', isPrimaryKey: true, isAutoIncrement: true },
          { id: 'f_a_buch_id', name: 'buch_id', type: 'INTEGER', allowNull: false, isIndexed: true },
          { id: 'f_a_leser_id', name: 'leser_id', type: 'INTEGER', allowNull: false, isIndexed: true },
          { id: 'f_a_von', name: 'ausgeliehen_am', type: 'DATE', allowNull: false },
          { id: 'f_a_zurueck', name: 'zurueckgegeben', type: 'BOOLEAN', defaultValue: 'false' },
        ],
        data: [
          { id: 1, buch_id: 1, leser_id: 1, ausgeliehen_am: '2026-12-10', zurueckgegeben: false },
        ],
      },
    ],
    relationships: [
      { id: 'r_buch_ausleihe', fromTableId: 't_buecher', fromFieldId: 'f_b_id', toTableId: 't_ausleihen', toFieldId: 'f_a_buch_id', type: '1:N', onDelete: 'RESTRICT' },
      { id: 'r_leser_ausleihe', fromTableId: 't_leser', fromFieldId: 'f_l_id', toTableId: 't_ausleihen', toFieldId: 'f_a_leser_id', type: '1:N', onDelete: 'RESTRICT' },
    ],
  },
  {
    id: 'edu_02_werkzeugvermietung',
    name: 'Uebung_02_Werkzeugvermietung',
    dbspFileName: '02_werkzeugvermietung.dbsp',
    titleDe: 'Übung 2: Werkzeugvermietung',
    titleEn: 'Exercise 2: Tool Rental',
    subtitleDe: 'Kunden, Werkzeuge & Vermietungen',
    subtitleEn: 'Customers, Tools & Rentals',
    badgeDe: 'PRAXIS · .dbsp v2.0',
    badgeEn: 'PRACTICE · .dbsp v2.0',
    accent: 'amber',
    tables: [
      {
        id: 't_kunden',
        name: 'kunden',
        fields: [
          { id: 'f_k_id', name: 'id', type: 'INTEGER', isPrimaryKey: true, isAutoIncrement: true },
          { id: 'f_k_name', name: 'nachname', type: 'VARCHAR', length: 80, allowNull: false },
          { id: 'f_k_ort', name: 'ort', type: 'VARCHAR', length: 80 },
        ],
        data: [
          { id: 1, nachname: 'Bauer', ort: 'Linz' },
          { id: 2, nachname: 'Hofer', ort: 'Graz' },
        ],
      },
      {
        id: 't_werkzeuge',
        name: 'werkzeuge',
        fields: [
          { id: 'f_w_id', name: 'id', type: 'INTEGER', isPrimaryKey: true, isAutoIncrement: true },
          { id: 'f_w_bez', name: 'bezeichnung', type: 'VARCHAR', length: 120, allowNull: false },
          { id: 'f_w_preis', name: 'tagespreis_eur', type: 'CURRENCY', allowNull: false },
        ],
        data: [
          { id: 1, bezeichnung: 'Bohrhammer SDS-Plus', tagespreis_eur: 24.5 },
          { id: 2, bezeichnung: 'Kappsäge 1800W', tagespreis_eur: 19.0 },
        ],
      },
      {
        id: 't_vermietungen',
        name: 'vermietungen',
        fields: [
          { id: 'f_v_id', name: 'id', type: 'INTEGER', isPrimaryKey: true, isAutoIncrement: true },
          { id: 'f_v_kid', name: 'kunde_id', type: 'INTEGER', allowNull: false, isIndexed: true },
          { id: 'f_v_wid', name: 'werkzeug_id', type: 'INTEGER', allowNull: false, isIndexed: true },
          { id: 'f_v_tage', name: 'miettage', type: 'INTEGER', allowNull: false },
        ],
        data: [
          { id: 1, kunde_id: 1, werkzeug_id: 1, miettage: 3 },
        ],
      },
    ],
    relationships: [
      { id: 'r_k_v', fromTableId: 't_kunden', fromFieldId: 'f_k_id', toTableId: 't_vermietungen', toFieldId: 'f_v_kid', type: '1:N', onDelete: 'RESTRICT' },
      { id: 'r_w_v', fromTableId: 't_werkzeuge', fromFieldId: 'f_w_id', toTableId: 't_vermietungen', toFieldId: 'f_v_wid', type: '1:N', onDelete: 'RESTRICT' },
    ],
  },
  {
    id: 'edu_03_schulverwaltung',
    name: 'Uebung_03_Schulverwaltung',
    dbspFileName: '03_schulverwaltung.dbsp',
    titleDe: 'Übung 3: Schulverwaltung',
    titleEn: 'Exercise 3: School Management',
    subtitleDe: 'Klassen, Schüler & Noten (CASCADE)',
    subtitleEn: 'Classes, Students & Grades (CASCADE)',
    badgeDe: 'PRÜFUNG · .dbsp v2.0',
    badgeEn: 'EXAM · .dbsp v2.0',
    accent: 'sky',
    tables: [
      {
        id: 't_klassen',
        name: 'klassen',
        fields: [
          { id: 'f_kl_id', name: 'id', type: 'INTEGER', isPrimaryKey: true, isAutoIncrement: true },
          { id: 'f_kl_bez', name: 'bezeichnung', type: 'VARCHAR', length: 20, allowNull: false, isUnique: true },
        ],
        data: [
          { id: 1, bezeichnung: '3AHIT' },
          { id: 2, bezeichnung: '4BHIT' },
        ],
      },
      {
        id: 't_schueler',
        name: 'schueler',
        fields: [
          { id: 'f_s_id', name: 'id', type: 'INTEGER', isPrimaryKey: true, isAutoIncrement: true },
          { id: 'f_s_name', name: 'nachname', type: 'VARCHAR', length: 80, allowNull: false },
          { id: 'f_s_klid', name: 'klasse_id', type: 'INTEGER', allowNull: false, isIndexed: true },
        ],
        data: [
          { id: 1, nachname: 'Wagner', klasse_id: 1 },
          { id: 2, nachname: 'Berger', klasse_id: 2 },
        ],
      },
      {
        id: 't_noten',
        name: 'noten',
        fields: [
          { id: 'f_n_id', name: 'id', type: 'INTEGER', isPrimaryKey: true, isAutoIncrement: true },
          { id: 'f_n_sid', name: 'schueler_id', type: 'INTEGER', allowNull: false, isIndexed: true },
          { id: 'f_n_fach', name: 'fach', type: 'VARCHAR', length: 60, allowNull: false },
          { id: 'f_n_wert', name: 'note', type: 'INTEGER', allowNull: false },
        ],
        data: [
          { id: 1, schueler_id: 1, fach: 'Datenbanken', note: 1 },
          { id: 2, schueler_id: 2, fach: 'Softwareentwicklung', note: 2 },
        ],
      },
    ],
    relationships: [
      { id: 'r_kl_s', fromTableId: 't_klassen', fromFieldId: 'f_kl_id', toTableId: 't_schueler', toFieldId: 'f_s_klid', type: '1:N', onDelete: 'RESTRICT' },
      { id: 'r_s_n', fromTableId: 't_schueler', fromFieldId: 'f_s_id', toTableId: 't_noten', toFieldId: 'f_n_sid', type: '1:N', onDelete: 'CASCADE' },
    ],
  },
];

export function findEducationTemplateById(id: string): EducationProjectTemplate | undefined {
  return EDUCATION_PROJECT_TEMPLATES.find((tpl) => tpl.id === id);
}
