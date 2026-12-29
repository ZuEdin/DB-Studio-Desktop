# Menüziele in DB Studio Desktop

Die statische Prüfung erfasst 248 Aufrufe von `onAction` in Menüband und Kopfzeile. Mehrere Schaltflächen können denselben Befehl auslösen. Alle 195 unterschiedlichen Befehle haben eine zugehörige Code-Stelle. Ob der Befehl in jeder Ansicht funktioniert, bleibt im laufenden Programm zu prüfen. Lokale Klickfunktionen und dynamische Erweiterungen sind in der Zählung nicht enthalten.

## Im Browser geprüft

Die [drei Playwright-Tests](../e2e/ribbonTargets.spec.ts) prüfen folgende Abläufe in einem neuen Projekt.

- Erstellen → Aktionsabfragen → Tabellenerstellungsabfrage erstellt eine Tabellenkopie.
- Erstellen → Diagramm öffnet den Editor. Nach Eingabe des Namens und Speichern erscheint das Diagramm in der Seitenleiste.
- Workflow-Entwurf → Debug-Konsole öffnet und schließt die Ausführungshistorie des aktiven Workflows.

## Auffälligkeiten

- **Externe Daten** öffnet für Access-Export, SQL-Export und Backup laden jeweils dieselbe Ansicht ([generalRibbonActions.ts:114](../frontend/hooks/controller/generalRibbonActions.ts#L114)). Beim ersten Öffnen ist [Import](../frontend/features/tools/ApiImportView.tsx#L62) ausgewählt. Export und Backup sind eigene Reiter.
- **Start** zeigt drei dauerhaft deaktivierte Schaltflächen für Summen, Rechtschreibung und weitere Optionen ([HomeTab.tsx:323](../frontend/components/ribbon/tabs/HomeTab.tsx#L323)).
- **Diagramme im Kontextmenü** bieten [Umbenennen und Löschen](../frontend/components/ItemContextMenu.tsx#L220) an. Für Diagramme fehlen die Änderungen am Datenbestand beim [Umbenennen](../frontend/hooks/controller/useAppContextMenu.ts#L149) und [Löschen](../frontend/hooks/controller/useAppContextMenu.ts#L57). Die Löschmeldung erscheint trotzdem.

## Datei

Alle elf Unterseiten der [Datei-Navigation](../frontend/features/backstage/components/BackstageNavSidebar.tsx#L75) haben einen passenden Inhaltsbereich. Die direkten Befehle wie Speichern sind separat verdrahtet.

- startseite → [AccessBackstageView.tsx:593](../frontend/features/backstage/AccessBackstageView.tsx#L593)
- neu → [AccessBackstageView.tsx:611](../frontend/features/backstage/AccessBackstageView.tsx#L611)
- oeffnen → [AccessBackstageView.tsx:618](../frontend/features/backstage/AccessBackstageView.tsx#L618)
- ueber_db_studio → [AccessBackstageView.tsx:641](../frontend/features/backstage/AccessBackstageView.tsx#L641)
- info → [AccessBackstageView.tsx:633](../frontend/features/backstage/AccessBackstageView.tsx#L633)
- speichern_unter → [AccessBackstageView.tsx:655](../frontend/features/backstage/AccessBackstageView.tsx#L655)
- export → [AccessBackstageView.tsx:676](../frontend/features/backstage/AccessBackstageView.tsx#L676)
- drucken → [AccessBackstageView.tsx:680](../frontend/features/backstage/AccessBackstageView.tsx#L680)
- feedback_bug → [AccessBackstageView.tsx:644](../frontend/features/backstage/AccessBackstageView.tsx#L644)
- konto → [AccessBackstageView.tsx:652](../frontend/features/backstage/AccessBackstageView.tsx#L652)
- optionen → [AccessBackstageView.tsx:653](../frontend/features/backstage/AccessBackstageView.tsx#L653)

## AppHeader

| Aufruf | Befehl | Verarbeitung |
|---|---|---|
| [AppHeader.tsx:185](../frontend/components/AppHeader.tsx#L185) | `project_backup` | [useAppController.ts:358](../frontend/hooks/useAppController.ts#L358) |

## CreateTab

| Aufruf | Befehl | Verarbeitung |
|---|---|---|
| [CreateTab.tsx:26](../frontend/components/ribbon/tabs/CreateTab.tsx#L26) | `create_table` | [useAppController.ts:382](../frontend/hooks/useAppController.ts#L382) |
| [CreateTab.tsx:28](../frontend/components/ribbon/tabs/CreateTab.tsx#L28) | `create_table_from_template` | [useAppController.ts:383](../frontend/hooks/useAppController.ts#L383) |
| [CreateTab.tsx:30](../frontend/components/ribbon/tabs/CreateTab.tsx#L30) | `open_table_template_manager` | [useAppController.ts:394](../frontend/hooks/useAppController.ts#L394) |
| [CreateTab.tsx:31](../frontend/components/ribbon/tabs/CreateTab.tsx#L31) | `save_current_as_template` | [useAppController.ts:395](../frontend/hooks/useAppController.ts#L395) |
| [CreateTab.tsx:36](../frontend/components/ribbon/tabs/CreateTab.tsx#L36) | `open_dach_template_hub` | [generalRibbonActions.ts:169](../frontend/hooks/controller/generalRibbonActions.ts#L169) |
| [CreateTab.tsx:41](../frontend/components/ribbon/tabs/CreateTab.tsx#L41) | `import_smart_multiformat` | [generalRibbonActions.ts:171](../frontend/hooks/controller/generalRibbonActions.ts#L171) |
| [CreateTab.tsx:47](../frontend/components/ribbon/tabs/CreateTab.tsx#L47) | `create_query` | [useAppController.ts:413](../frontend/hooks/useAppController.ts#L413) |
| [CreateTab.tsx:48](../frontend/components/ribbon/tabs/CreateTab.tsx#L48) | `open_ai_copilot` | [generalRibbonActions.ts:174](../frontend/hooks/controller/generalRibbonActions.ts#L174) |
| [CreateTab.tsx:55](../frontend/components/ribbon/tabs/CreateTab.tsx#L55) | `wizard_duplicate` | [useAppController.ts:436](../frontend/hooks/useAppController.ts#L436) |
| [CreateTab.tsx:56](../frontend/components/ribbon/tabs/CreateTab.tsx#L56) | `wizard_inconsistency` | [useAppController.ts:437](../frontend/hooks/useAppController.ts#L437) |
| [CreateTab.tsx:66](../frontend/components/ribbon/tabs/CreateTab.tsx#L66) | `wizard_append` | [useAppController.ts:438](../frontend/hooks/useAppController.ts#L438) |
| [CreateTab.tsx:67](../frontend/components/ribbon/tabs/CreateTab.tsx#L67) | `wizard_delete` | [useAppController.ts:439](../frontend/hooks/useAppController.ts#L439) |
| [CreateTab.tsx:68](../frontend/components/ribbon/tabs/CreateTab.tsx#L68) | `wizard_update` | [useAppController.ts:440](../frontend/hooks/useAppController.ts#L440) |
| [CreateTab.tsx:69](../frontend/components/ribbon/tabs/CreateTab.tsx#L69) | `wizard_maketable` | [useAppController.ts:414](../frontend/hooks/useAppController.ts#L414) |
| [CreateTab.tsx:77](../frontend/components/ribbon/tabs/CreateTab.tsx#L77) | `create_form` | [useAppController.ts:442](../frontend/hooks/useAppController.ts#L442) |
| [CreateTab.tsx:82](../frontend/components/ribbon/tabs/CreateTab.tsx#L82) | `create_login_form` | [useAppController.ts:444](../frontend/hooks/useAppController.ts#L444) |
| [CreateTab.tsx:83](../frontend/components/ribbon/tabs/CreateTab.tsx#L83) | `create_usermgmt_form` | [useAppController.ts:452](../frontend/hooks/useAppController.ts#L452) |
| [CreateTab.tsx:84](../frontend/components/ribbon/tabs/CreateTab.tsx#L84) | `create_register_form` | [useAppController.ts:461](../frontend/hooks/useAppController.ts#L461) |
| [CreateTab.tsx:92](../frontend/components/ribbon/tabs/CreateTab.tsx#L92) | `create_page` | [useAppController.ts:470](../frontend/hooks/useAppController.ts#L470) |
| [CreateTab.tsx:97](../frontend/components/ribbon/tabs/CreateTab.tsx#L97) | `create_report` | [useAppController.ts:441](../frontend/hooks/useAppController.ts#L441) |
| [CreateTab.tsx:102](../frontend/components/ribbon/tabs/CreateTab.tsx#L102) | `create_chart` | [useAppController.ts:415](../frontend/hooks/useAppController.ts#L415) |
| [CreateTab.tsx:107](../frontend/components/ribbon/tabs/CreateTab.tsx#L107) | `logic_designer` | [generalRibbonActions.ts:156](../frontend/hooks/controller/generalRibbonActions.ts#L156) |
| [CreateTab.tsx:108](../frontend/components/ribbon/tabs/CreateTab.tsx#L108) | `create_workflow` | [useAppController.ts:481](../frontend/hooks/useAppController.ts#L481) |

## ERDiagramTab

| Aufruf | Befehl | Verarbeitung |
|---|---|---|
| [ERDiagramTab.tsx:75](../frontend/components/ribbon/tabs/ERDiagramTab.tsx#L75) | `save_relationships` | [erDiagramRibbonActions.ts:12](../frontend/hooks/controller/erDiagramRibbonActions.ts#L12) |
| [ERDiagramTab.tsx:109](../frontend/components/ribbon/tabs/ERDiagramTab.tsx#L109) | `create_table` | [useAppController.ts:382](../frontend/hooks/useAppController.ts#L382) |
| [ERDiagramTab.tsx:117](../frontend/components/ribbon/tabs/ERDiagramTab.tsx#L117) | `show_all_tables_in_erd` | [erDiagramRibbonActions.ts:29](../frontend/hooks/controller/erDiagramRibbonActions.ts#L29) |
| [ERDiagramTab.tsx:289](../frontend/components/ribbon/tabs/ERDiagramTab.tsx#L289) | `validate_foreign_keys` | [erDiagramRibbonActions.ts:51](../frontend/hooks/controller/erDiagramRibbonActions.ts#L51) |
| [ERDiagramTab.tsx:297](../frontend/components/ribbon/tabs/ERDiagramTab.tsx#L297) | `export_fk_ddl` | [erDiagramRibbonActions.ts:75](../frontend/hooks/controller/erDiagramRibbonActions.ts#L75) |
| [ERDiagramTab.tsx:328](../frontend/components/ribbon/tabs/ERDiagramTab.tsx#L328) | `export_er_image` | [erDiagramRibbonActions.ts:103](../frontend/hooks/controller/erDiagramRibbonActions.ts#L103) |

## ExternalDataTab

| Aufruf | Befehl | Verarbeitung |
|---|---|---|
| [ExternalDataTab.tsx:20](../frontend/components/ribbon/tabs/ExternalDataTab.tsx#L20) | `open_sync_matrix` | [generalRibbonActions.ts:216](../frontend/hooks/controller/generalRibbonActions.ts#L216) |
| [ExternalDataTab.tsx:25](../frontend/components/ribbon/tabs/ExternalDataTab.tsx#L25) | `open_construction_offline` | [generalRibbonActions.ts:219](../frontend/hooks/controller/generalRibbonActions.ts#L219) |
| [ExternalDataTab.tsx:33](../frontend/components/ribbon/tabs/ExternalDataTab.tsx#L33) | `open_gaeb_interfaces` | [generalRibbonActions.ts:220](../frontend/hooks/controller/generalRibbonActions.ts#L220) |
| [ExternalDataTab.tsx:43](../frontend/components/ribbon/tabs/ExternalDataTab.tsx#L43) | `import_smart_multiformat` | [generalRibbonActions.ts:171](../frontend/hooks/controller/generalRibbonActions.ts#L171) |
| [ExternalDataTab.tsx:51](../frontend/components/ribbon/tabs/ExternalDataTab.tsx#L51) | `import_smart_multiformat` | [generalRibbonActions.ts:171](../frontend/hooks/controller/generalRibbonActions.ts#L171) |
| [ExternalDataTab.tsx:60](../frontend/components/ribbon/tabs/ExternalDataTab.tsx#L60) | `import_excel` | [generalRibbonActions.ts:54](../frontend/hooks/controller/generalRibbonActions.ts#L54) |
| [ExternalDataTab.tsx:69](../frontend/components/ribbon/tabs/ExternalDataTab.tsx#L69) | `open_csv_migration` | [generalRibbonActions.ts:167](../frontend/hooks/controller/generalRibbonActions.ts#L167) |
| [ExternalDataTab.tsx:78](../frontend/components/ribbon/tabs/ExternalDataTab.tsx#L78) | `open_access_mdb` | [generalRibbonActions.ts:58](../frontend/hooks/controller/generalRibbonActions.ts#L58) |
| [ExternalDataTab.tsx:87](../frontend/components/ribbon/tabs/ExternalDataTab.tsx#L87) | `import_schema` | [generalRibbonActions.ts:69](../frontend/hooks/controller/generalRibbonActions.ts#L69) |
| [ExternalDataTab.tsx:96](../frontend/components/ribbon/tabs/ExternalDataTab.tsx#L96) | `open_ast_sync` | [generalRibbonActions.ts:63](../frontend/hooks/controller/generalRibbonActions.ts#L63) |
| [ExternalDataTab.tsx:105](../frontend/components/ribbon/tabs/ExternalDataTab.tsx#L105) | `export_excel` | [generalRibbonActions.ts:72](../frontend/hooks/controller/generalRibbonActions.ts#L72) |
| [ExternalDataTab.tsx:115](../frontend/components/ribbon/tabs/ExternalDataTab.tsx#L115) | `export_access` | **Gemeinsame Ansicht** · [generalRibbonActions.ts:114](../frontend/hooks/controller/generalRibbonActions.ts#L114) |
| [ExternalDataTab.tsx:124](../frontend/components/ribbon/tabs/ExternalDataTab.tsx#L124) | `export_sql` | **Gemeinsame Ansicht** · [generalRibbonActions.ts:115](../frontend/hooks/controller/generalRibbonActions.ts#L115) |
| [ExternalDataTab.tsx:133](../frontend/components/ribbon/tabs/ExternalDataTab.tsx#L133) | `open_nextcloud_generator` | [generalRibbonActions.ts:227](../frontend/hooks/controller/generalRibbonActions.ts#L227) |
| [ExternalDataTab.tsx:134](../frontend/components/ribbon/tabs/ExternalDataTab.tsx#L134) | `api_import` | [generalRibbonActions.ts:51](../frontend/hooks/controller/generalRibbonActions.ts#L51) |
| [ExternalDataTab.tsx:135](../frontend/components/ribbon/tabs/ExternalDataTab.tsx#L135) | `sharepoint_import` | [generalRibbonActions.ts:53](../frontend/hooks/controller/generalRibbonActions.ts#L53) |
| [ExternalDataTab.tsx:136](../frontend/components/ribbon/tabs/ExternalDataTab.tsx#L136) | `live_sync` | [generalRibbonActions.ts:52](../frontend/hooks/controller/generalRibbonActions.ts#L52) |
| [ExternalDataTab.tsx:140](../frontend/components/ribbon/tabs/ExternalDataTab.tsx#L140) | `open_webhook_hub` | [generalRibbonActions.ts:211](../frontend/hooks/controller/generalRibbonActions.ts#L211) |
| [ExternalDataTab.tsx:141](../frontend/components/ribbon/tabs/ExternalDataTab.tsx#L141) | `open_automation_modal` | [generalRibbonActions.ts:205](../frontend/hooks/controller/generalRibbonActions.ts#L205) |
| [ExternalDataTab.tsx:145](../frontend/components/ribbon/tabs/ExternalDataTab.tsx#L145) | `save` | [generalRibbonActions.ts:120](../frontend/hooks/controller/generalRibbonActions.ts#L120) |
| [ExternalDataTab.tsx:146](../frontend/components/ribbon/tabs/ExternalDataTab.tsx#L146) | `load_backup` | **Gemeinsame Ansicht** · [generalRibbonActions.ts:116](../frontend/hooks/controller/generalRibbonActions.ts#L116) |

## FileTab

| Aufruf | Befehl | Verarbeitung |
|---|---|---|
| [FileTab.tsx:22](../frontend/components/ribbon/tabs/FileTab.tsx#L22) | `new_db` | [useAppController.ts:362](../frontend/hooks/useAppController.ts#L362) |
| [FileTab.tsx:29](../frontend/components/ribbon/tabs/FileTab.tsx#L29) | `save` | [generalRibbonActions.ts:120](../frontend/hooks/controller/generalRibbonActions.ts#L120) |
| [FileTab.tsx:36](../frontend/components/ribbon/tabs/FileTab.tsx#L36) | `close_project` | [useAppController.ts:361](../frontend/hooks/useAppController.ts#L361) |
| [FileTab.tsx:63](../frontend/components/ribbon/tabs/FileTab.tsx#L63) | `open_app_info` | [generalRibbonActions.ts:161](../frontend/hooks/controller/generalRibbonActions.ts#L161) |

## FormDesignTab

| Aufruf | Befehl | Verarbeitung |
|---|---|---|
| [FormDesignTab.tsx:89](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L89) | `form_export_code` | [FormDesignerView.tsx:214](../frontend/features/forms/FormDesignerView.tsx#L214) |
| [FormDesignTab.tsx:104](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L104) | `form_add_text_input` | [FormDesignerView.tsx:235](../frontend/features/forms/FormDesignerView.tsx#L235) |
| [FormDesignTab.tsx:110](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L110) | `form_add_dropdown_input` | [FormDesignerView.tsx:236](../frontend/features/forms/FormDesignerView.tsx#L236) |
| [FormDesignTab.tsx:118](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L118) | `form_add_checkbox_input` | [FormDesignerView.tsx:237](../frontend/features/forms/FormDesignerView.tsx#L237) |
| [FormDesignTab.tsx:126](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L126) | `form_add_date_input` | [FormDesignerView.tsx:238](../frontend/features/forms/FormDesignerView.tsx#L238) |
| [FormDesignTab.tsx:136](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L136) | `form_add_subform` | [FormDesignerView.tsx:239](../frontend/features/forms/FormDesignerView.tsx#L239) |
| [FormDesignTab.tsx:144](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L144) | `form_add_label` | [FormDesignerView.tsx:234](../frontend/features/forms/FormDesignerView.tsx#L234) |
| [FormDesignTab.tsx:159](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L159) | `form_add_container` | [FormDesignerView.tsx:256](../frontend/features/forms/FormDesignerView.tsx#L256) |
| [FormDesignTab.tsx:164](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L164) | `form_add_2col` | [FormDesignerView.tsx:257](../frontend/features/forms/FormDesignerView.tsx#L257) |
| [FormDesignTab.tsx:169](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L169) | `form_add_tabs` | [FormDesignerView.tsx:263](../frontend/features/forms/FormDesignerView.tsx#L263) |
| [FormDesignTab.tsx:174](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L174) | `form_add_accordion` | [FormDesignerView.tsx:269](../frontend/features/forms/FormDesignerView.tsx#L269) |
| [FormDesignTab.tsx:183](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L183) | `form_rules_builder` | [FormDesignerView.tsx:210](../frontend/features/forms/FormDesignerView.tsx#L210) |
| [FormDesignTab.tsx:189](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L189) | `form_formula_editor` | [FormDesignerView.tsx:211](../frontend/features/forms/FormDesignerView.tsx#L211) |
| [FormDesignTab.tsx:195](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L195) | `form_field_rbac` | [FormDesignerView.tsx:212](../frontend/features/forms/FormDesignerView.tsx#L212) |
| [FormDesignTab.tsx:201](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L201) | `form_lifecycle_hooks` | [FormDesignerView.tsx:213](../frontend/features/forms/FormDesignerView.tsx#L213) |
| [FormDesignTab.tsx:211](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L211) | `form_add_button` | [FormDesignerView.tsx:245](../frontend/features/forms/FormDesignerView.tsx#L245) |
| [FormDesignTab.tsx:221](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L221) | `form_add_dropdown_button` | [FormDesignerView.tsx:249](../frontend/features/forms/FormDesignerView.tsx#L249) |
| [FormDesignTab.tsx:230](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L230) | `form_add_gaeb_picker` | [FormDesignerView.tsx:275](../frontend/features/forms/FormDesignerView.tsx#L275) |
| [FormDesignTab.tsx:235](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L235) | `form_add_measurement_grid` | [FormDesignerView.tsx:276](../frontend/features/forms/FormDesignerView.tsx#L276) |
| [FormDesignTab.tsx:240](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L240) | `form_add_four_eyes` | [FormDesignerView.tsx:277](../frontend/features/forms/FormDesignerView.tsx#L277) |
| [FormDesignTab.tsx:245](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L245) | `form_add_signature` | [FormDesignerView.tsx:278](../frontend/features/forms/FormDesignerView.tsx#L278) |
| [FormDesignTab.tsx:250](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L250) | `form_add_photo_marker` | [FormDesignerView.tsx:279](../frontend/features/forms/FormDesignerView.tsx#L279) |
| [FormDesignTab.tsx:255](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L255) | `form_add_barcode` | [FormDesignerView.tsx:282](../frontend/features/forms/FormDesignerView.tsx#L282) |
| [FormDesignTab.tsx:264](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L264) | `form_duplicate` | [FormDesignerView.tsx:216](../frontend/features/forms/FormDesignerView.tsx#L216) |
| [FormDesignTab.tsx:269](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L269) | `form_delete` | [FormDesignerView.tsx:217](../frontend/features/forms/FormDesignerView.tsx#L217) |
| [FormDesignTab.tsx:278](../frontend/components/ribbon/tabs/FormDesignTab.tsx#L278) | `form_open_print` | [FormDesignerView.tsx:215](../frontend/features/forms/FormDesignerView.tsx#L215) |

## HomeTab

| Aufruf | Befehl | Verarbeitung |
|---|---|---|
| [HomeTab.tsx:198](../frontend/components/ribbon/tabs/HomeTab.tsx#L198) | `relationships` | [generalRibbonActions.ts:39](../frontend/hooks/controller/generalRibbonActions.ts#L39) |
| [HomeTab.tsx:206](../frontend/components/ribbon/tabs/HomeTab.tsx#L206) | `form_filter_advanced` | [useFormViewState.ts:303](../frontend/features/forms/hooks/useFormViewState.ts#L303), [useTableFormActions.ts:100](../frontend/features/tables/hooks/useTableFormActions.ts#L100) |
| [HomeTab.tsx:213](../frontend/components/ribbon/tabs/HomeTab.tsx#L213) | `form_sort_asc` | [useFormViewState.ts:256](../frontend/features/forms/hooks/useFormViewState.ts#L256), [useTableFormActions.ts:106](../frontend/features/tables/hooks/useTableFormActions.ts#L106) |
| [HomeTab.tsx:220](../frontend/components/ribbon/tabs/HomeTab.tsx#L220) | `form_sort_desc` | [useFormViewState.ts:265](../frontend/features/forms/hooks/useFormViewState.ts#L265), [useTableFormActions.ts:111](../frontend/features/tables/hooks/useTableFormActions.ts#L111) |
| [HomeTab.tsx:227](../frontend/components/ribbon/tabs/HomeTab.tsx#L227) | `form_clear_sort` | [useFormViewState.ts:274](../frontend/features/forms/hooks/useFormViewState.ts#L274), [useTableFormActions.ts:116](../frontend/features/tables/hooks/useTableFormActions.ts#L116) |
| [HomeTab.tsx:238](../frontend/components/ribbon/tabs/HomeTab.tsx#L238) | `form_filter_selection` | [useFormViewState.ts:284](../frontend/features/forms/hooks/useFormViewState.ts#L284), [useTableFormActions.ts:88](../frontend/features/tables/hooks/useTableFormActions.ts#L88) |
| [HomeTab.tsx:246](../frontend/components/ribbon/tabs/HomeTab.tsx#L246) | `form_filter_advanced` | [useFormViewState.ts:303](../frontend/features/forms/hooks/useFormViewState.ts#L303), [useTableFormActions.ts:100](../frontend/features/tables/hooks/useTableFormActions.ts#L100) |
| [HomeTab.tsx:254](../frontend/components/ribbon/tabs/HomeTab.tsx#L254) | `form_toggle_filter` | [useFormViewState.ts:277](../frontend/features/forms/hooks/useFormViewState.ts#L277), [useTableFormActions.ts:103](../frontend/features/tables/hooks/useTableFormActions.ts#L103) |
| [HomeTab.tsx:273](../frontend/components/ribbon/tabs/HomeTab.tsx#L273) | `form_refresh` | [useFormViewState.ts:306](../frontend/features/forms/hooks/useFormViewState.ts#L306), [useTableFormActions.ts:119](../frontend/features/tables/hooks/useTableFormActions.ts#L119) |
| [HomeTab.tsx:280](../frontend/components/ribbon/tabs/HomeTab.tsx#L280) | `form_new_record` | [useFormViewState.ts:229](../frontend/features/forms/hooks/useFormViewState.ts#L229), [useTableFormActions.ts:54](../frontend/features/tables/hooks/useTableFormActions.ts#L54) |
| [HomeTab.tsx:287](../frontend/components/ribbon/tabs/HomeTab.tsx#L287) | `form_save_record` | [useFormViewState.ts:232](../frontend/features/forms/hooks/useFormViewState.ts#L232), [useTableFormActions.ts:123](../frontend/features/tables/hooks/useTableFormActions.ts#L123) |
| [HomeTab.tsx:305](../frontend/components/ribbon/tabs/HomeTab.tsx#L305) | `form_delete_record` | [useFormViewState.ts:241](../frontend/features/forms/hooks/useFormViewState.ts#L241), [useTableFormActions.ts:57](../frontend/features/tables/hooks/useTableFormActions.ts#L57) |
| [HomeTab.tsx:311](../frontend/components/ribbon/tabs/HomeTab.tsx#L311) | `form_delete_cascade` | [useFormViewState.ts:251](../frontend/features/forms/hooks/useFormViewState.ts#L251), [useTableFormActions.ts:75](../frontend/features/tables/hooks/useTableFormActions.ts#L75) |
| [HomeTab.tsx:349](../frontend/components/ribbon/tabs/HomeTab.tsx#L349) | `audit_trail` | [generalRibbonActions.ts:154](../frontend/hooks/controller/generalRibbonActions.ts#L154) |
| [HomeTab.tsx:350](../frontend/components/ribbon/tabs/HomeTab.tsx#L350) | `security_manager` | [generalRibbonActions.ts:126](../frontend/hooks/controller/generalRibbonActions.ts#L126) |
| [HomeTab.tsx:354](../frontend/components/ribbon/tabs/HomeTab.tsx#L354) | `logic_designer` | [generalRibbonActions.ts:156](../frontend/hooks/controller/generalRibbonActions.ts#L156) |
| [HomeTab.tsx:355](../frontend/components/ribbon/tabs/HomeTab.tsx#L355) | `dbstudio_backend` | [generalRibbonActions.ts:40](../frontend/hooks/controller/generalRibbonActions.ts#L40) |
| [HomeTab.tsx:359](../frontend/components/ribbon/tabs/HomeTab.tsx#L359) | `tickets_board` | [useAppController.ts:410](../frontend/hooks/useAppController.ts#L410) |
| [HomeTab.tsx:360](../frontend/components/ribbon/tabs/HomeTab.tsx#L360) | `version_control` | [generalRibbonActions.ts:48](../frontend/hooks/controller/generalRibbonActions.ts#L48) |
| [HomeTab.tsx:361](../frontend/components/ribbon/tabs/HomeTab.tsx#L361) | `open_ai_copilot` | [generalRibbonActions.ts:174](../frontend/hooks/controller/generalRibbonActions.ts#L174) |

## PageDesignTab

| Aufruf | Befehl | Verarbeitung |
|---|---|---|
| [PageDesignTab.tsx:58](../frontend/components/ribbon/tabs/PageDesignTab.tsx#L58) | `page_add_component` | [PageDesigner.tsx:74](../frontend/features/pages/PageDesigner.tsx#L74) |
| [PageDesignTab.tsx:68](../frontend/components/ribbon/tabs/PageDesignTab.tsx#L68) | `page_apply_preset` | [PageDesigner.tsx:56](../frontend/features/pages/PageDesigner.tsx#L56) |
| [PageDesignTab.tsx:69](../frontend/components/ribbon/tabs/PageDesignTab.tsx#L69) | `page_open_presets_modal` | [PageDesigner.tsx:54](../frontend/features/pages/PageDesigner.tsx#L54) |
| [PageDesignTab.tsx:70](../frontend/components/ribbon/tabs/PageDesignTab.tsx#L70) | `page_clear_layout` | [PageDesigner.tsx:58](../frontend/features/pages/PageDesigner.tsx#L58) |
| [PageDesignTab.tsx:75](../frontend/components/ribbon/tabs/PageDesignTab.tsx#L75) | `page_open_presets_modal` | [PageDesigner.tsx:54](../frontend/features/pages/PageDesigner.tsx#L54) |
| [PageDesignTab.tsx:375](../frontend/components/ribbon/tabs/PageDesignTab.tsx#L375) | `page_live_preview` | [useAppController.ts:305](../frontend/hooks/useAppController.ts#L305) |

## PagesTab

| Aufruf | Befehl | Verarbeitung |
|---|---|---|
| [PagesTab.tsx:16](../frontend/components/ribbon/tabs/PagesTab.tsx#L16) | `navigation_designer` | [generalRibbonActions.ts:155](../frontend/hooks/controller/generalRibbonActions.ts#L155) |
| [PagesTab.tsx:20](../frontend/components/ribbon/tabs/PagesTab.tsx#L20) | `create_custom_component` | [generalRibbonActions.ts:49](../frontend/hooks/controller/generalRibbonActions.ts#L49) |
| [PagesTab.tsx:21](../frontend/components/ribbon/tabs/PagesTab.tsx#L21) | `manage_custom_components` | [generalRibbonActions.ts:50](../frontend/hooks/controller/generalRibbonActions.ts#L50) |
| [PagesTab.tsx:25](../frontend/components/ribbon/tabs/PagesTab.tsx#L25) | `logic_designer` | [generalRibbonActions.ts:156](../frontend/hooks/controller/generalRibbonActions.ts#L156) |
| [PagesTab.tsx:26](../frontend/components/ribbon/tabs/PagesTab.tsx#L26) | `security_manager` | [generalRibbonActions.ts:126](../frontend/hooks/controller/generalRibbonActions.ts#L126) |
| [PagesTab.tsx:30](../frontend/components/ribbon/tabs/PagesTab.tsx#L30) | `api_routing_designer` | [generalRibbonActions.ts:157](../frontend/hooks/controller/generalRibbonActions.ts#L157) |
| [PagesTab.tsx:31](../frontend/components/ribbon/tabs/PagesTab.tsx#L31) | `lifecycle_designer` | [generalRibbonActions.ts:158](../frontend/hooks/controller/generalRibbonActions.ts#L158) |
| [PagesTab.tsx:32](../frontend/components/ribbon/tabs/PagesTab.tsx#L32) | `multi_tenancy_wizard` | [generalRibbonActions.ts:159](../frontend/hooks/controller/generalRibbonActions.ts#L159) |
| [PagesTab.tsx:33](../frontend/components/ribbon/tabs/PagesTab.tsx#L33) | `data_seeder_view` | [generalRibbonActions.ts:160](../frontend/hooks/controller/generalRibbonActions.ts#L160) |
| [PagesTab.tsx:37](../frontend/components/ribbon/tabs/PagesTab.tsx#L37) | `theme_designer` | [generalRibbonActions.ts:162](../frontend/hooks/controller/generalRibbonActions.ts#L162) |
| [PagesTab.tsx:41](../frontend/components/ribbon/tabs/PagesTab.tsx#L41) | `generate_dummy` | [generalRibbonActions.ts:70](../frontend/hooks/controller/generalRibbonActions.ts#L70) |

## ProjectsTab

| Aufruf | Befehl | Verarbeitung |
|---|---|---|
| [ProjectsTab.tsx:24](../frontend/components/ribbon/tabs/ProjectsTab.tsx#L24) | `open_project_merger` | [generalRibbonActions.ts:168](../frontend/hooks/controller/generalRibbonActions.ts#L168) |
| [ProjectsTab.tsx:34](../frontend/components/ribbon/tabs/ProjectsTab.tsx#L34) | `project_dashboard` | [generalRibbonActions.ts:42](../frontend/hooks/controller/generalRibbonActions.ts#L42) |
| [ProjectsTab.tsx:40](../frontend/components/ribbon/tabs/ProjectsTab.tsx#L40) | `project_requirements` | [generalRibbonActions.ts:43](../frontend/hooks/controller/generalRibbonActions.ts#L43) |
| [ProjectsTab.tsx:46](../frontend/components/ribbon/tabs/ProjectsTab.tsx#L46) | `project_vmodel` | [generalRibbonActions.ts:44](../frontend/hooks/controller/generalRibbonActions.ts#L44) |
| [ProjectsTab.tsx:55](../frontend/components/ribbon/tabs/ProjectsTab.tsx#L55) | `open_whitelabel_doc` | [generalRibbonActions.ts:164](../frontend/hooks/controller/generalRibbonActions.ts#L164) |
| [ProjectsTab.tsx:61](../frontend/components/ribbon/tabs/ProjectsTab.tsx#L61) | `open_client_approval` | [generalRibbonActions.ts:165](../frontend/hooks/controller/generalRibbonActions.ts#L165) |
| [ProjectsTab.tsx:67](../frontend/components/ribbon/tabs/ProjectsTab.tsx#L67) | `open_openapi_exporter` | [generalRibbonActions.ts:166](../frontend/hooks/controller/generalRibbonActions.ts#L166) |
| [ProjectsTab.tsx:73](../frontend/components/ribbon/tabs/ProjectsTab.tsx#L73) | `open_csv_migration` | [generalRibbonActions.ts:167](../frontend/hooks/controller/generalRibbonActions.ts#L167) |
| [ProjectsTab.tsx:82](../frontend/components/ribbon/tabs/ProjectsTab.tsx#L82) | `project_dotnet` | [generalRibbonActions.ts:45](../frontend/hooks/controller/generalRibbonActions.ts#L45) |
| [ProjectsTab.tsx:88](../frontend/components/ribbon/tabs/ProjectsTab.tsx#L88) | `project_sqlite` | [generalRibbonActions.ts:46](../frontend/hooks/controller/generalRibbonActions.ts#L46) |
| [ProjectsTab.tsx:97](../frontend/components/ribbon/tabs/ProjectsTab.tsx#L97) | `project_rebuild` | [generalRibbonActions.ts:47](../frontend/hooks/controller/generalRibbonActions.ts#L47) |

## QueryDesignTab

| Aufruf | Befehl | Verarbeitung |
|---|---|---|
| [QueryDesignTab.tsx:59](../frontend/components/ribbon/tabs/QueryDesignTab.tsx#L59) | `query_run` | [queryRibbonActions.ts:30](../frontend/hooks/controller/queryRibbonActions.ts#L30) |
| [QueryDesignTab.tsx:102](../frontend/components/ribbon/tabs/QueryDesignTab.tsx#L102) | `query_open_sql_view` | [queryRibbonActions.ts:69](../frontend/hooks/controller/queryRibbonActions.ts#L69) |
| [QueryDesignTab.tsx:118](../frontend/components/ribbon/tabs/QueryDesignTab.tsx#L118) | `query_set_type_select` | [queryRibbonActions.ts:57](../frontend/hooks/controller/queryRibbonActions.ts#L57) |
| [QueryDesignTab.tsx:133](../frontend/components/ribbon/tabs/QueryDesignTab.tsx#L133) | `query_open_crosstab_wizard` | [queryRibbonActions.ts:61](../frontend/hooks/controller/queryRibbonActions.ts#L61) |
| [QueryDesignTab.tsx:191](../frontend/components/ribbon/tabs/QueryDesignTab.tsx#L191) | `query_toggle_totals` | [queryRibbonActions.ts:39](../frontend/hooks/controller/queryRibbonActions.ts#L39) |
| [QueryDesignTab.tsx:198](../frontend/components/ribbon/tabs/QueryDesignTab.tsx#L198) | `query_add_table_node` | [queryRibbonActions.ts:73](../frontend/hooks/controller/queryRibbonActions.ts#L73) |
| [QueryDesignTab.tsx:206](../frontend/components/ribbon/tabs/QueryDesignTab.tsx#L206) | `query_add_calculated_field` | [queryRibbonActions.ts:99](../frontend/hooks/controller/queryRibbonActions.ts#L99) |
| [QueryDesignTab.tsx:214](../frontend/components/ribbon/tabs/QueryDesignTab.tsx#L214) | `query_open_join_props` | [queryRibbonActions.ts:95](../frontend/hooks/controller/queryRibbonActions.ts#L95) |
| [QueryDesignTab.tsx:225](../frontend/components/ribbon/tabs/QueryDesignTab.tsx#L225) | `query_open_parameters_modal` | [queryRibbonActions.ts:96](../frontend/hooks/controller/queryRibbonActions.ts#L96) |
| [QueryDesignTab.tsx:233](../frontend/components/ribbon/tabs/QueryDesignTab.tsx#L233) | `query_toggle_distinct` | [queryRibbonActions.ts:116](../frontend/hooks/controller/queryRibbonActions.ts#L116) |
| [QueryDesignTab.tsx:241](../frontend/components/ribbon/tabs/QueryDesignTab.tsx#L241) | `query_open_criteria_helper` | [queryRibbonActions.ts:98](../frontend/hooks/controller/queryRibbonActions.ts#L98) |
| [QueryDesignTab.tsx:256](../frontend/components/ribbon/tabs/QueryDesignTab.tsx#L256) | `query_open_window_functions` | [queryRibbonActions.ts:100](../frontend/hooks/controller/queryRibbonActions.ts#L100) |
| [QueryDesignTab.tsx:262](../frontend/components/ribbon/tabs/QueryDesignTab.tsx#L262) | `query_open_cte_builder` | [queryRibbonActions.ts:101](../frontend/hooks/controller/queryRibbonActions.ts#L101) |
| [QueryDesignTab.tsx:268](../frontend/components/ribbon/tabs/QueryDesignTab.tsx#L268) | `query_open_set_operations` | [queryRibbonActions.ts:102](../frontend/hooks/controller/queryRibbonActions.ts#L102) |
| [QueryDesignTab.tsx:274](../frontend/components/ribbon/tabs/QueryDesignTab.tsx#L274) | `query_open_explain_plan` | [queryRibbonActions.ts:103](../frontend/hooks/controller/queryRibbonActions.ts#L103) |
| [QueryDesignTab.tsx:284](../frontend/components/ribbon/tabs/QueryDesignTab.tsx#L284) | `query_open_access_converter` | [queryRibbonActions.ts:65](../frontend/hooks/controller/queryRibbonActions.ts#L65) |
| [QueryDesignTab.tsx:291](../frontend/components/ribbon/tabs/QueryDesignTab.tsx#L291) | `query_export_as_view` | [queryRibbonActions.ts:133](../frontend/hooks/controller/queryRibbonActions.ts#L133) |
| [QueryDesignTab.tsx:299](../frontend/components/ribbon/tabs/QueryDesignTab.tsx#L299) | `query_open_export_modal` | [queryRibbonActions.ts:97](../frontend/hooks/controller/queryRibbonActions.ts#L97) |

## ReportDesignTab

| Aufruf | Befehl | Verarbeitung |
|---|---|---|
| [ReportDesignTab.tsx:44](../frontend/components/ribbon/tabs/ReportDesignTab.tsx#L44) | `report_update_style` | [useAppController.ts:326](../frontend/hooks/useAppController.ts#L326) |
| [ReportDesignTab.tsx:48](../frontend/components/ribbon/tabs/ReportDesignTab.tsx#L48) | `report_update_settings` | [useAppController.ts:335](../frontend/hooks/useAppController.ts#L335) |
| [ReportDesignTab.tsx:309](../frontend/components/ribbon/tabs/ReportDesignTab.tsx#L309) | `report_open_band_model` | [ReportDesignerView.tsx:61](../frontend/features/reports/ReportDesignerView.tsx#L61) |
| [ReportDesignTab.tsx:317](../frontend/components/ribbon/tabs/ReportDesignTab.tsx#L317) | `report_open_label_thermal` | [ReportDesignerView.tsx:62](../frontend/features/reports/ReportDesignerView.tsx#L62) |
| [ReportDesignTab.tsx:325](../frontend/components/ribbon/tabs/ReportDesignTab.tsx#L325) | `report_open_pdf_workflow` | [ReportDesignerView.tsx:63](../frontend/features/reports/ReportDesignerView.tsx#L63) |

## SecurityTab

| Aufruf | Befehl | Verarbeitung |
|---|---|---|
| [SecurityTab.tsx:43](../frontend/components/ribbon/tabs/SecurityTab.tsx#L43) | `open_security_auth` | [generalRibbonActions.ts:131](../frontend/hooks/controller/generalRibbonActions.ts#L131) |
| [SecurityTab.tsx:51](../frontend/components/ribbon/tabs/SecurityTab.tsx#L51) | `open_security_auth` | [generalRibbonActions.ts:131](../frontend/hooks/controller/generalRibbonActions.ts#L131) |
| [SecurityTab.tsx:60](../frontend/components/ribbon/tabs/SecurityTab.tsx#L60) | `open_security_ad` | [generalRibbonActions.ts:132](../frontend/hooks/controller/generalRibbonActions.ts#L132) |
| [SecurityTab.tsx:69](../frontend/components/ribbon/tabs/SecurityTab.tsx#L69) | `open_security_auth` | [generalRibbonActions.ts:131](../frontend/hooks/controller/generalRibbonActions.ts#L131) |
| [SecurityTab.tsx:78](../frontend/components/ribbon/tabs/SecurityTab.tsx#L78) | `open_security_auth` | [generalRibbonActions.ts:131](../frontend/hooks/controller/generalRibbonActions.ts#L131) |
| [SecurityTab.tsx:93](../frontend/components/ribbon/tabs/SecurityTab.tsx#L93) | `open_security_matrix` | [generalRibbonActions.ts:137](../frontend/hooks/controller/generalRibbonActions.ts#L137) |
| [SecurityTab.tsx:101](../frontend/components/ribbon/tabs/SecurityTab.tsx#L101) | `open_security_matrix` | [generalRibbonActions.ts:137](../frontend/hooks/controller/generalRibbonActions.ts#L137) |
| [SecurityTab.tsx:110](../frontend/components/ribbon/tabs/SecurityTab.tsx#L110) | `open_security_roles` | [generalRibbonActions.ts:143](../frontend/hooks/controller/generalRibbonActions.ts#L143) |
| [SecurityTab.tsx:119](../frontend/components/ribbon/tabs/SecurityTab.tsx#L119) | `open_security_matrix` | [generalRibbonActions.ts:137](../frontend/hooks/controller/generalRibbonActions.ts#L137) |
| [SecurityTab.tsx:128](../frontend/components/ribbon/tabs/SecurityTab.tsx#L128) | `open_security_roles` | [generalRibbonActions.ts:143](../frontend/hooks/controller/generalRibbonActions.ts#L143) |
| [SecurityTab.tsx:143](../frontend/components/ribbon/tabs/SecurityTab.tsx#L143) | `open_security_rls` | [generalRibbonActions.ts:193](../frontend/hooks/controller/generalRibbonActions.ts#L193) |
| [SecurityTab.tsx:151](../frontend/components/ribbon/tabs/SecurityTab.tsx#L151) | `open_security_rls` | [generalRibbonActions.ts:193](../frontend/hooks/controller/generalRibbonActions.ts#L193) |
| [SecurityTab.tsx:160](../frontend/components/ribbon/tabs/SecurityTab.tsx#L160) | `open_security_rls` | [generalRibbonActions.ts:193](../frontend/hooks/controller/generalRibbonActions.ts#L193) |
| [SecurityTab.tsx:169](../frontend/components/ribbon/tabs/SecurityTab.tsx#L169) | `open_security_rls` | [generalRibbonActions.ts:193](../frontend/hooks/controller/generalRibbonActions.ts#L193) |
| [SecurityTab.tsx:184](../frontend/components/ribbon/tabs/SecurityTab.tsx#L184) | `open_audit_trail` | [generalRibbonActions.ts:195](../frontend/hooks/controller/generalRibbonActions.ts#L195) |
| [SecurityTab.tsx:192](../frontend/components/ribbon/tabs/SecurityTab.tsx#L192) | `open_audit_trail` | [generalRibbonActions.ts:195](../frontend/hooks/controller/generalRibbonActions.ts#L195) |
| [SecurityTab.tsx:201](../frontend/components/ribbon/tabs/SecurityTab.tsx#L201) | `open_audit_trail` | [generalRibbonActions.ts:195](../frontend/hooks/controller/generalRibbonActions.ts#L195) |
| [SecurityTab.tsx:210](../frontend/components/ribbon/tabs/SecurityTab.tsx#L210) | `open_audit_trail` | [generalRibbonActions.ts:195](../frontend/hooks/controller/generalRibbonActions.ts#L195) |
| [SecurityTab.tsx:223](../frontend/components/ribbon/tabs/SecurityTab.tsx#L223) | `security_manager` | [generalRibbonActions.ts:126](../frontend/hooks/controller/generalRibbonActions.ts#L126) |
| [SecurityTab.tsx:231](../frontend/components/ribbon/tabs/SecurityTab.tsx#L231) | `open_security_scripts` | [generalRibbonActions.ts:149](../frontend/hooks/controller/generalRibbonActions.ts#L149) |
| [SecurityTab.tsx:239](../frontend/components/ribbon/tabs/SecurityTab.tsx#L239) | `open_security_scripts` | [generalRibbonActions.ts:149](../frontend/hooks/controller/generalRibbonActions.ts#L149) |
| [SecurityTab.tsx:248](../frontend/components/ribbon/tabs/SecurityTab.tsx#L248) | `open_security_scripts` | [generalRibbonActions.ts:149](../frontend/hooks/controller/generalRibbonActions.ts#L149) |

## TableDesignTab

| Aufruf | Befehl | Verarbeitung |
|---|---|---|
| [TableDesignTab.tsx:57](../frontend/components/ribbon/tabs/TableDesignTab.tsx#L57) | `table_add_field_typed` | [tableRibbonActions.ts:48](../frontend/hooks/controller/tableRibbonActions.ts#L48) |
| [TableDesignTab.tsx:99](../frontend/components/ribbon/tabs/TableDesignTab.tsx#L99) | `table_open_ddl` | [tableRibbonActions.ts:203](../frontend/hooks/controller/tableRibbonActions.ts#L203) |
| [TableDesignTab.tsx:114](../frontend/components/ribbon/tabs/TableDesignTab.tsx#L114) | `table_add_field` | [tableRibbonActions.ts:29](../frontend/hooks/controller/tableRibbonActions.ts#L29) |
| [TableDesignTab.tsx:181](../frontend/components/ribbon/tabs/TableDesignTab.tsx#L181) | `table_toggle_pk` | [tableRibbonActions.ts:82](../frontend/hooks/controller/tableRibbonActions.ts#L82) |
| [TableDesignTab.tsx:188](../frontend/components/ribbon/tabs/TableDesignTab.tsx#L188) | `table_toggle_nullable` | [tableRibbonActions.ts:97](../frontend/hooks/controller/tableRibbonActions.ts#L97) |
| [TableDesignTab.tsx:196](../frontend/components/ribbon/tabs/TableDesignTab.tsx#L196) | `table_toggle_unique` | [tableRibbonActions.ts:113](../frontend/hooks/controller/tableRibbonActions.ts#L113) |
| [TableDesignTab.tsx:204](../frontend/components/ribbon/tabs/TableDesignTab.tsx#L204) | `table_delete_selected_field` | [tableRibbonActions.ts:129](../frontend/hooks/controller/tableRibbonActions.ts#L129) |
| [TableDesignTab.tsx:215](../frontend/components/ribbon/tabs/TableDesignTab.tsx#L215) | `table_open_computed_modal` | [tableRibbonActions.ts:205](../frontend/hooks/controller/tableRibbonActions.ts#L205) |
| [TableDesignTab.tsx:223](../frontend/components/ribbon/tabs/TableDesignTab.tsx#L223) | `table_open_sequence_modal` | [tableRibbonActions.ts:206](../frontend/hooks/controller/tableRibbonActions.ts#L206) |
| [TableDesignTab.tsx:231](../frontend/components/ribbon/tabs/TableDesignTab.tsx#L231) | `table_open_validation_modal` | [tableRibbonActions.ts:207](../frontend/hooks/controller/tableRibbonActions.ts#L207) |
| [TableDesignTab.tsx:246](../frontend/components/ribbon/tabs/TableDesignTab.tsx#L246) | `table_open_templates_modal` | [tableRibbonActions.ts:204](../frontend/hooks/controller/tableRibbonActions.ts#L204) |
| [TableDesignTab.tsx:252](../frontend/components/ribbon/tabs/TableDesignTab.tsx#L252) | `table_apply_audit_fields` | [tableRibbonActions.ts:143](../frontend/hooks/controller/tableRibbonActions.ts#L143) |
| [TableDesignTab.tsx:260](../frontend/components/ribbon/tabs/TableDesignTab.tsx#L260) | `table_open_gaeb_import` | [tableRibbonActions.ts:208](../frontend/hooks/controller/tableRibbonActions.ts#L208) |
| [TableDesignTab.tsx:268](../frontend/components/ribbon/tabs/TableDesignTab.tsx#L268) | `relationships` | [generalRibbonActions.ts:39](../frontend/hooks/controller/generalRibbonActions.ts#L39) |
| [TableDesignTab.tsx:283](../frontend/components/ribbon/tabs/TableDesignTab.tsx#L283) | `table_generate_mock` | [tableRibbonActions.ts:167](../frontend/hooks/controller/tableRibbonActions.ts#L167) |
| [TableDesignTab.tsx:289](../frontend/components/ribbon/tabs/TableDesignTab.tsx#L289) | `table_generate_mock` | [tableRibbonActions.ts:167](../frontend/hooks/controller/tableRibbonActions.ts#L167) |
| [TableDesignTab.tsx:297](../frontend/components/ribbon/tabs/TableDesignTab.tsx#L297) | `table_generate_mock` | [tableRibbonActions.ts:167](../frontend/hooks/controller/tableRibbonActions.ts#L167) |
| [TableDesignTab.tsx:305](../frontend/components/ribbon/tabs/TableDesignTab.tsx#L305) | `table_open_mock_generator` | [tableRibbonActions.ts:209](../frontend/hooks/controller/tableRibbonActions.ts#L209) |

## WorkflowDesignTab

| Aufruf | Befehl | Verarbeitung |
|---|---|---|
| [WorkflowDesignTab.tsx:35](../frontend/components/ribbon/tabs/WorkflowDesignTab.tsx#L35) | `save_workflow` | [workflowRibbonActions.ts:119](../frontend/hooks/controller/workflowRibbonActions.ts#L119) |
| [WorkflowDesignTab.tsx:40](../frontend/components/ribbon/tabs/WorkflowDesignTab.tsx#L40) | `test_workflow` | [workflowRibbonActions.ts:83](../frontend/hooks/controller/workflowRibbonActions.ts#L83) |
| [WorkflowDesignTab.tsx:45](../frontend/components/ribbon/tabs/WorkflowDesignTab.tsx#L45) | `toggle_workflow_console` | [workflowRibbonActions.ts:19](../frontend/hooks/controller/workflowRibbonActions.ts#L19) |
| [WorkflowDesignTab.tsx:53](../frontend/components/ribbon/tabs/WorkflowDesignTab.tsx#L53) | `add_trigger_node` | [workflowRibbonActions.ts:24](../frontend/hooks/controller/workflowRibbonActions.ts#L24) |
| [WorkflowDesignTab.tsx:58](../frontend/components/ribbon/tabs/WorkflowDesignTab.tsx#L58) | `add_db_action_node` | [workflowRibbonActions.ts:25](../frontend/hooks/controller/workflowRibbonActions.ts#L25) |
| [WorkflowDesignTab.tsx:63](../frontend/components/ribbon/tabs/WorkflowDesignTab.tsx#L63) | `add_email_node` | [workflowRibbonActions.ts:26](../frontend/hooks/controller/workflowRibbonActions.ts#L26) |
| [WorkflowDesignTab.tsx:68](../frontend/components/ribbon/tabs/WorkflowDesignTab.tsx#L68) | `add_export_node` | [workflowRibbonActions.ts:27](../frontend/hooks/controller/workflowRibbonActions.ts#L27) |
| [WorkflowDesignTab.tsx:76](../frontend/components/ribbon/tabs/WorkflowDesignTab.tsx#L76) | `add_condition_node` | [workflowRibbonActions.ts:28](../frontend/hooks/controller/workflowRibbonActions.ts#L28) |
| [WorkflowDesignTab.tsx:81](../frontend/components/ribbon/tabs/WorkflowDesignTab.tsx#L81) | `add_loop_node` | [workflowRibbonActions.ts:29](../frontend/hooks/controller/workflowRibbonActions.ts#L29) |
| [WorkflowDesignTab.tsx:86](../frontend/components/ribbon/tabs/WorkflowDesignTab.tsx#L86) | `add_api_node` | [workflowRibbonActions.ts:30](../frontend/hooks/controller/workflowRibbonActions.ts#L30) |
| [WorkflowDesignTab.tsx:94](../frontend/components/ribbon/tabs/WorkflowDesignTab.tsx#L94) | `open_automation_modal` | [generalRibbonActions.ts:205](../frontend/hooks/controller/generalRibbonActions.ts#L205) |
| [WorkflowDesignTab.tsx:99](../frontend/components/ribbon/tabs/WorkflowDesignTab.tsx#L99) | `open_webhook_hub` | [generalRibbonActions.ts:211](../frontend/hooks/controller/generalRibbonActions.ts#L211) |
| [WorkflowDesignTab.tsx:107](../frontend/components/ribbon/tabs/WorkflowDesignTab.tsx#L107) | `toggle_workflow_active` | [workflowRibbonActions.ts:107](../frontend/hooks/controller/workflowRibbonActions.ts#L107) |

## CloudBridgeGroups

| Aufruf | Befehl | Verarbeitung |
|---|---|---|
| [CloudBridgeGroups.tsx:47](../frontend/components/ribbon/tabs/deploy/CloudBridgeGroups.tsx#L47) | `open_docker_deployer` | [generalRibbonActions.ts:198](../frontend/hooks/controller/generalRibbonActions.ts#L198) |
| [CloudBridgeGroups.tsx:55](../frontend/components/ribbon/tabs/deploy/CloudBridgeGroups.tsx#L55) | `open_docker_deployer` | [generalRibbonActions.ts:198](../frontend/hooks/controller/generalRibbonActions.ts#L198) |
| [CloudBridgeGroups.tsx:64](../frontend/components/ribbon/tabs/deploy/CloudBridgeGroups.tsx#L64) | `open_cicd_pipeline` | [generalRibbonActions.ts:201](../frontend/hooks/controller/generalRibbonActions.ts#L201) |
| [CloudBridgeGroups.tsx:73](../frontend/components/ribbon/tabs/deploy/CloudBridgeGroups.tsx#L73) | `open_automation_modal` | [generalRibbonActions.ts:205](../frontend/hooks/controller/generalRibbonActions.ts#L205) |
| [CloudBridgeGroups.tsx:82](../frontend/components/ribbon/tabs/deploy/CloudBridgeGroups.tsx#L82) | `open_webhook_hub` | [generalRibbonActions.ts:211](../frontend/hooks/controller/generalRibbonActions.ts#L211) |
| [CloudBridgeGroups.tsx:91](../frontend/components/ribbon/tabs/deploy/CloudBridgeGroups.tsx#L91) | `open_deployment_modal` | [generalRibbonActions.ts:197](../frontend/hooks/controller/generalRibbonActions.ts#L197) |
| [CloudBridgeGroups.tsx:100](../frontend/components/ribbon/tabs/deploy/CloudBridgeGroups.tsx#L100) | `dbstudio_backend` | [generalRibbonActions.ts:40](../frontend/hooks/controller/generalRibbonActions.ts#L40) |
| [CloudBridgeGroups.tsx:109](../frontend/components/ribbon/tabs/deploy/CloudBridgeGroups.tsx#L109) | `open_sync_matrix` | [generalRibbonActions.ts:216](../frontend/hooks/controller/generalRibbonActions.ts#L216) |
| [CloudBridgeGroups.tsx:118](../frontend/components/ribbon/tabs/deploy/CloudBridgeGroups.tsx#L118) | `open_offline_sync` | [generalRibbonActions.ts:215](../frontend/hooks/controller/generalRibbonActions.ts#L215) |
| [CloudBridgeGroups.tsx:127](../frontend/components/ribbon/tabs/deploy/CloudBridgeGroups.tsx#L127) | `open_envs` | [generalRibbonActions.ts:188](../frontend/hooks/controller/generalRibbonActions.ts#L188) |
| [CloudBridgeGroups.tsx:160](../frontend/components/ribbon/tabs/deploy/CloudBridgeGroups.tsx#L160) | `deploy_to_bridge` | [generalRibbonActions.ts:335](../frontend/hooks/controller/generalRibbonActions.ts#L335) |
| [CloudBridgeGroups.tsx:175](../frontend/components/ribbon/tabs/deploy/CloudBridgeGroups.tsx#L175) | `deploy_to_bridge` | [generalRibbonActions.ts:335](../frontend/hooks/controller/generalRibbonActions.ts#L335) |
| [CloudBridgeGroups.tsx:186](../frontend/components/ribbon/tabs/deploy/CloudBridgeGroups.tsx#L186) | `deploy_to_bridge_clean` | [generalRibbonActions.ts:309](../frontend/hooks/controller/generalRibbonActions.ts#L309) |
| [CloudBridgeGroups.tsx:195](../frontend/components/ribbon/tabs/deploy/CloudBridgeGroups.tsx#L195) | `clean_local_deploy_dir` | [generalRibbonActions.ts:276](../frontend/hooks/controller/generalRibbonActions.ts#L276) |
| [CloudBridgeGroups.tsx:204](../frontend/components/ribbon/tabs/deploy/CloudBridgeGroups.tsx#L204) | `choose_local_deploy_dir` | [generalRibbonActions.ts:244](../frontend/hooks/controller/generalRibbonActions.ts#L244) |
| [CloudBridgeGroups.tsx:213](../frontend/components/ribbon/tabs/deploy/CloudBridgeGroups.tsx#L213) | `open_version_control` | [generalRibbonActions.ts:271](../frontend/hooks/controller/generalRibbonActions.ts#L271) |
| [CloudBridgeGroups.tsx:222](../frontend/components/ribbon/tabs/deploy/CloudBridgeGroups.tsx#L222) | `reveal_deploy_dir` | [generalRibbonActions.ts:294](../frontend/hooks/controller/generalRibbonActions.ts#L294) |
| [CloudBridgeGroups.tsx:233](../frontend/components/ribbon/tabs/deploy/CloudBridgeGroups.tsx#L233) | `open_bridge_runner` | [generalRibbonActions.ts:235](../frontend/hooks/controller/generalRibbonActions.ts#L235) |
| [CloudBridgeGroups.tsx:242](../frontend/components/ribbon/tabs/deploy/CloudBridgeGroups.tsx#L242) | `open_bridge_options` | [generalRibbonActions.ts:239](../frontend/hooks/controller/generalRibbonActions.ts#L239) |
| [CloudBridgeGroups.tsx:251](../frontend/components/ribbon/tabs/deploy/CloudBridgeGroups.tsx#L251) | `open_bridge_options` | [generalRibbonActions.ts:239](../frontend/hooks/controller/generalRibbonActions.ts#L239) |

## CoreOpsGroups

| Aufruf | Befehl | Verarbeitung |
|---|---|---|
| [CoreOpsGroups.tsx:31](../frontend/components/ribbon/tabs/deploy/CoreOpsGroups.tsx#L31) | `open_schema_diff` | [generalRibbonActions.ts:190](../frontend/hooks/controller/generalRibbonActions.ts#L190) |
| [CoreOpsGroups.tsx:39](../frontend/components/ribbon/tabs/deploy/CoreOpsGroups.tsx#L39) | `open_schema_diff` | [generalRibbonActions.ts:190](../frontend/hooks/controller/generalRibbonActions.ts#L190) |
| [CoreOpsGroups.tsx:48](../frontend/components/ribbon/tabs/deploy/CoreOpsGroups.tsx#L48) | `open_schema_diff` | [generalRibbonActions.ts:190](../frontend/hooks/controller/generalRibbonActions.ts#L190) |
| [CoreOpsGroups.tsx:57](../frontend/components/ribbon/tabs/deploy/CoreOpsGroups.tsx#L57) | `open_migrations` | [generalRibbonActions.ts:189](../frontend/hooks/controller/generalRibbonActions.ts#L189) |
| [CoreOpsGroups.tsx:66](../frontend/components/ribbon/tabs/deploy/CoreOpsGroups.tsx#L66) | `open_ast_sync` | [generalRibbonActions.ts:63](../frontend/hooks/controller/generalRibbonActions.ts#L63) |
| [CoreOpsGroups.tsx:79](../frontend/components/ribbon/tabs/deploy/CoreOpsGroups.tsx#L79) | `open_openapi_mock` | [generalRibbonActions.ts:191](../frontend/hooks/controller/generalRibbonActions.ts#L191) |
| [CoreOpsGroups.tsx:87](../frontend/components/ribbon/tabs/deploy/CoreOpsGroups.tsx#L87) | `open_openapi_mock` | [generalRibbonActions.ts:191](../frontend/hooks/controller/generalRibbonActions.ts#L191) |
| [CoreOpsGroups.tsx:96](../frontend/components/ribbon/tabs/deploy/CoreOpsGroups.tsx#L96) | `open_openapi_mock` | [generalRibbonActions.ts:191](../frontend/hooks/controller/generalRibbonActions.ts#L191) |
| [CoreOpsGroups.tsx:105](../frontend/components/ribbon/tabs/deploy/CoreOpsGroups.tsx#L105) | `open_openapi_mock` | [generalRibbonActions.ts:191](../frontend/hooks/controller/generalRibbonActions.ts#L191) |
| [CoreOpsGroups.tsx:118](../frontend/components/ribbon/tabs/deploy/CoreOpsGroups.tsx#L118) | `open_security_rls` | [generalRibbonActions.ts:193](../frontend/hooks/controller/generalRibbonActions.ts#L193) |
| [CoreOpsGroups.tsx:126](../frontend/components/ribbon/tabs/deploy/CoreOpsGroups.tsx#L126) | `open_security_rls` | [generalRibbonActions.ts:193](../frontend/hooks/controller/generalRibbonActions.ts#L193) |
| [CoreOpsGroups.tsx:135](../frontend/components/ribbon/tabs/deploy/CoreOpsGroups.tsx#L135) | `open_security_rls` | [generalRibbonActions.ts:193](../frontend/hooks/controller/generalRibbonActions.ts#L193) |
| [CoreOpsGroups.tsx:144](../frontend/components/ribbon/tabs/deploy/CoreOpsGroups.tsx#L144) | `open_audit_trail` | [generalRibbonActions.ts:195](../frontend/hooks/controller/generalRibbonActions.ts#L195) |
| [CoreOpsGroups.tsx:157](../frontend/components/ribbon/tabs/deploy/CoreOpsGroups.tsx#L157) | `open_integrations` | [generalRibbonActions.ts:187](../frontend/hooks/controller/generalRibbonActions.ts#L187) |
| [CoreOpsGroups.tsx:165](../frontend/components/ribbon/tabs/deploy/CoreOpsGroups.tsx#L165) | `open_integrations` | [generalRibbonActions.ts:187](../frontend/hooks/controller/generalRibbonActions.ts#L187) |
| [CoreOpsGroups.tsx:174](../frontend/components/ribbon/tabs/deploy/CoreOpsGroups.tsx#L174) | `open_integrations` | [generalRibbonActions.ts:187](../frontend/hooks/controller/generalRibbonActions.ts#L187) |
| [CoreOpsGroups.tsx:183](../frontend/components/ribbon/tabs/deploy/CoreOpsGroups.tsx#L183) | `open_integrations` | [generalRibbonActions.ts:187](../frontend/hooks/controller/generalRibbonActions.ts#L187) |

## EcosystemRibbonGroups

| Aufruf | Befehl | Verarbeitung |
|---|---|---|
| [EcosystemRibbonGroups.tsx:26](../frontend/components/ribbon/tabs/deploy/EcosystemRibbonGroups.tsx#L26) | `open_desktop_packaging` | [generalRibbonActions.ts:232](../frontend/hooks/controller/generalRibbonActions.ts#L232) |
| [EcosystemRibbonGroups.tsx:34](../frontend/components/ribbon/tabs/deploy/EcosystemRibbonGroups.tsx#L34) | `open_desktop_packaging` | [generalRibbonActions.ts:232](../frontend/hooks/controller/generalRibbonActions.ts#L232) |
| [EcosystemRibbonGroups.tsx:43](../frontend/components/ribbon/tabs/deploy/EcosystemRibbonGroups.tsx#L43) | `open_wordpress_generator` | [generalRibbonActions.ts:224](../frontend/hooks/controller/generalRibbonActions.ts#L224) |
| [EcosystemRibbonGroups.tsx:52](../frontend/components/ribbon/tabs/deploy/EcosystemRibbonGroups.tsx#L52) | `open_nextcloud_generator` | [generalRibbonActions.ts:227](../frontend/hooks/controller/generalRibbonActions.ts#L227) |
| [EcosystemRibbonGroups.tsx:61](../frontend/components/ribbon/tabs/deploy/EcosystemRibbonGroups.tsx#L61) | `open_efcore_generator` | [generalRibbonActions.ts:230](../frontend/hooks/controller/generalRibbonActions.ts#L230) |
| [EcosystemRibbonGroups.tsx:70](../frontend/components/ribbon/tabs/deploy/EcosystemRibbonGroups.tsx#L70) | `backend_export` | [useAppController.ts:313](../frontend/hooks/useAppController.ts#L313), [Workspace.tsx:151](../frontend/components/Workspace.tsx#L151) |
