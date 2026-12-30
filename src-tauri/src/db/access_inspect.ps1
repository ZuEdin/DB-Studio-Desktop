$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding($false)
$path = $env:DBSTUDIO_ACCESS_FILE
$warnings = New-Object 'System.Collections.Generic.List[string]'
Add-Type -AssemblyName System.Web.Extensions
$json = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$json.MaxJsonLength = [int]::MaxValue
$invariant = [Globalization.CultureInfo]::InvariantCulture
$providers = @('Microsoft.ACE.OLEDB.16.0', 'Microsoft.ACE.OLEDB.12.0', 'Microsoft.Jet.OLEDB.4.0')
$conn = $null
$usedProvider = ''
foreach ($prov in $providers) {
  try {
    $cs = New-Object System.Data.OleDb.OleDbConnectionStringBuilder
    $cs.Provider = $prov
    $cs['Data Source'] = $path
    $cs['Mode'] = 'Read'
    if ($env:DBSTUDIO_ACCESS_PASSWORD) { $cs['Jet OLEDB:Database Password'] = $env:DBSTUDIO_ACCESS_PASSWORD }
    $c = New-Object System.Data.OleDb.OleDbConnection($cs.ConnectionString)
    $c.Open()
    $conn = $c
    $usedProvider = $prov
    break
  } catch { if ($c) { $c.Dispose() } }
}
if (-not $conn) {
  throw "Kein passender Microsoft ACE/Jet OLEDB-Treiber gefunden oder Passwort ungültig."
}
$schemaTables = $conn.GetOleDbSchemaTable([System.Data.OleDb.OleDbSchemaGuid]::Tables, $null)
$pkSchema = $null
try { $pkSchema = $conn.GetOleDbSchemaTable([System.Data.OleDb.OleDbSchemaGuid]::Primary_Keys, $null) } catch { $warnings.Add('OLEDB: ' + $_.Exception.Message) }
$fkSchema = $null
try { $fkSchema = $conn.GetOleDbSchemaTable([System.Data.OleDb.OleDbSchemaGuid]::Foreign_Keys, $null) } catch { $warnings.Add('OLEDB: ' + $_.Exception.Message) }
$viewSchema = $null
try { $viewSchema = $conn.GetOleDbSchemaTable([System.Data.OleDb.OleDbSchemaGuid]::Views, $null) } catch { $warnings.Add('OLEDB: ' + $_.Exception.Message) }
$procSchema = $null
try { $procSchema = $conn.GetOleDbSchemaTable([System.Data.OleDb.OleDbSchemaGuid]::Procedures, $null) } catch { $warnings.Add('OLEDB: ' + $_.Exception.Message) }

$pkMap = @{}
if ($pkSchema) {
  foreach ($pkRow in $pkSchema.Rows) {
    $tblN = "$($pkRow['TABLE_NAME'])"
    $colN = "$($pkRow['COLUMN_NAME'])"
    if ($tblN -and $colN) {
      $pkMap[$tblN] = @($pkMap[$tblN] | Where-Object { $_ }) + $colN
    }
  }
}

# Optional read-only DAO pass to inspect Access column Format metadata (pure DATE vs TIME vs DATETIME)
$dateKindMap = @{}
try {
  $daoEngine = New-Object -ComObject DAO.DBEngine.120
  $daoConnect = if ($env:DBSTUDIO_ACCESS_PASSWORD) { ";PWD=$($env:DBSTUDIO_ACCESS_PASSWORD)" } else { '' }
  $daoDb = $daoEngine.OpenDatabase($path, $false, $true, $daoConnect)
  try {
    foreach ($td in $daoDb.TableDefs) {
      $tdName = [string]$td.Name
      if ($tdName -match '^(MSys|~)') { continue }
      foreach ($fld in $td.Fields) {
        if ([int]$fld.Type -ne 8) { continue } # dbDate = 8
        $fmtVal = ''
        try { $fmtVal = [string]$fld.Properties.Item('Format').Value } catch {}
        $fmtTrim = $fmtVal.Trim()
        if ($fmtTrim) {
          $lower = $fmtTrim.ToLowerInvariant()
          if (($lower -in @('short date','medium date','long date','datum, kurz','datum, mittel','datum, lang')) -or
              (($lower -match '[ymd]') -and ($lower -notmatch '[hs]') -and ($lower -notmatch 'general|standard|time|zeit'))) {
            $dateKindMap["$tdName`0$($fld.Name)"] = 'Date'
          } elseif (($lower -in @('short time','medium time','long time','zeit, kurz','zeit, mittel','zeit, lang')) -or
              (($lower -match '[hs]') -and ($lower -notmatch '[yd]') -and ($lower -notmatch 'general|standard|date|datum'))) {
            $dateKindMap["$tdName`0$($fld.Name)"] = 'Time'
          }
        }
      }
    }
  } finally {
    $daoDb.Close()
  }
} catch {}

$ambiguousMidnightCols = New-Object 'System.Collections.Generic.HashSet[string]'

# Stream rows into the pipe. Only publish stdout if the entire command succeeds.
$out = New-Object IO.StreamWriter([Console]::OpenStandardOutput(), [Console]::OutputEncoding, 65536)
$out.Write('{"tables":[')
$tableCount = 0
foreach ($row in $schemaTables.Rows) {
  $tType = [string]$row['TABLE_TYPE']
  $tName = [string]$row['TABLE_NAME']
  if ($tName -match '^(MSys|~)' -or $tType -eq 'SYSTEM TABLE') { continue }
  if ($tType -eq 'LINK') { throw "Verknuepfte Tabelle $tName wird nicht unterstuetzt." }
  if ($tType -ne 'TABLE') { continue }
  $cmd = $conn.CreateCommand()
  $reader = $null
  $expected = '?'
  $count = 0
  try {
    $ident = '[' + $tName.Replace(']',']]') + ']'
    $cmd.CommandText = "SELECT COUNT(*) FROM $ident"
    $expected = [long]$cmd.ExecuteScalar()
    $cmd.CommandText = "SELECT * FROM $ident"
    $reader = $cmd.ExecuteReader()
    $keys = $pkMap[$tName]
    $cols = @(for ($i=0; $i -lt $reader.FieldCount; $i++) {
      $name = $reader.GetName($i)
      $rawDt = $reader.GetFieldType($i).Name
      $dk = $dateKindMap["$tName`0$name"]
      $outDt = if ($rawDt -eq 'DateTime' -and $dk) { $dk } else { $rawDt }
      @{ name=$name; dataType=$outDt; isPrimaryKey=($keys -contains $name) }
    })
    $header = @{name=$tName; columns=$cols; rowCount=$expected}
    if ($keys.Count -eq 1) { $header.primaryKey = $keys[0] }
    if ($tableCount -gt 0) { $out.Write(',') }
    $out.Write(($json.Serialize($header).TrimEnd('}') + ',"rows":['))
    $record = @{}
    while ($reader.Read()) {
      for ($i=0; $i -lt $cols.Count; $i++) {
        $value = $reader.GetValue($i)
        if ($value -is [DBNull]) { $value = $null }
        elseif ($value -is [datetime]) {
          $dk = $dateKindMap["$tName`0$($cols[$i].name)"]
          if ($dk -eq 'Date' -and $value.TimeOfDay -eq [TimeSpan]::Zero) {
            $value = $value.ToString('yyyy-MM-dd',$invariant)
          } elseif ($dk -eq 'Time' -or $value.Date -eq [datetime]::FromOADate(0)) {
            $value = $value.ToString('HH:mm:ss.FFFFFFF',$invariant)
          } else {
            if (-not $dk -and $value.TimeOfDay -eq [TimeSpan]::Zero) {
              [void]$ambiguousMidnightCols.Add("$tName.$($cols[$i].name)")
            }
            $value = $value.ToString('yyyy-MM-dd HH:mm:ss.FFFFFFF',$invariant)
          }
        } elseif ($value -is [decimal] -or $value -is [long]) { $value = $value.ToString($invariant) }
        elseif ($value -is [byte[]]) { $value = 'data:application/octet-stream;base64,' + [Convert]::ToBase64String($value) }
        $record[$cols[$i].name] = $value
      }
      if ($count) { $out.Write(',') }
      $out.Write($json.Serialize($record))
      $count++
    }
    if ($count -ne $expected) { throw 'Unvollstaendige Daten' }
    $out.Write(']}')
    $tableCount++
  } catch {
    throw "Tabelle $tName (Soll $expected, Ist $count): $($_.Exception.Message)"
  } finally {
    if ($reader) { $reader.Dispose() }
    $cmd.Dispose()
  }
}
$relationships = @()
if ($fkSchema) {
  foreach ($fk in $fkSchema.Rows) {
    $fromT = "$($fk['PK_TABLE_NAME'])"
    $fromC = "$($fk['PK_COLUMN_NAME'])"
    $toT = "$($fk['FK_TABLE_NAME'])"
    $toC = "$($fk['FK_COLUMN_NAME'])"
    $fkName = "$($fk['FK_NAME'])"
    $delRule = "$($fk['DELETE_RULE'])"
    $updRule = "$($fk['UPDATE_RULE'])"
    if ($fromT -and $toT -and $fromC -and $toC) {
      $relationships += @{
        name = if ($fkName) { $fkName } else { "rel_$($fromT)_$($toT)" }
        fromTable = $fromT
        fromColumn = $fromC
        toTable = $toT
        toColumn = $toC
        cascadeDelete = ($delRule -eq 'CASCADE')
        cascadeUpdate = ($updRule -eq 'CASCADE')
      }
    }
  }
}

$queries = @()
$seenQueryNames = @{}
if ($viewSchema) {
  foreach ($v in $viewSchema.Rows) {
    $qName = "$($v['TABLE_NAME'])"
    $qSql = "$($v['VIEW_DEFINITION'])"
    if ($qName -and -not $qName.StartsWith('~') -and -not $qName.StartsWith('MSys') -and -not $seenQueryNames.ContainsKey($qName)) {
      $seenQueryNames[$qName] = $true
      $queries += @{
        id = "qry_$($qName -replace '[^a-zA-Z0-9]', '_')"
        name = $qName
        sql = $qSql
      }
    }
  }
}
if ($procSchema) {
  foreach ($p in $procSchema.Rows) {
    $qName = "$($p['PROCEDURE_NAME'])"
    $qSql = "$($p['PROCEDURE_DEFINITION'])"
    if ($qName -and -not $qName.StartsWith('~') -and -not $qName.StartsWith('MSys') -and -not $seenQueryNames.ContainsKey($qName)) {
      $seenQueryNames[$qName] = $true
      $queries += @{
        id = "qry_$($qName -replace '[^a-zA-Z0-9]', '_')"
        name = $qName
        sql = $qSql
      }
    }
  }
}

$forms = @()
$reports = @()
$macros = @()
$vbaModules = @()
$seenForms = @{}
$seenReports = @{}
$seenMacros = @{}
$seenVba = @{}

# Optional: MSysObjects abfragen (falls Lesezugriff erlaubt)
try {
  $sysCmd = $conn.CreateCommand()
  $sysCmd.CommandText = "SELECT Name, Type FROM MSysObjects WHERE Type IN (5, -32768, -32764, -32766, -32761)"
  $sysReader = $sysCmd.ExecuteReader()
  while ($sysReader.Read()) {
    $objName = "$($sysReader['Name'])"
    $objType = [int]$sysReader['Type']
    if (-not $objName -or $objName.StartsWith('~') -or $objName.StartsWith('MSys') -or $objName.StartsWith('f_')) { continue }
    if ($objType -eq 5 -and -not $seenQueryNames.ContainsKey($objName)) {
      $seenQueryNames[$objName] = $true
      $queries += @{
        id = "qry_$($objName -replace '[^a-zA-Z0-9]', '_')"
        name = $objName
        sql = ''
      }
    } elseif ($objType -eq -32768 -and -not $seenForms.ContainsKey($objName)) {
      $seenForms[$objName] = $true
      $forms += @{
        id = "frm_$($objName -replace '[^a-zA-Z0-9]', '_')"
        name = $objName
        sourceTable = $null
      }
    } elseif ($objType -eq -32764 -and -not $seenReports.ContainsKey($objName)) {
      $seenReports[$objName] = $true
      $reports += @{
        id = "rpt_$($objName -replace '[^a-zA-Z0-9]', '_')"
        name = $objName
        sourceTable = $null
      }
    } elseif ($objType -eq -32766 -and -not $seenMacros.ContainsKey($objName)) {
      $seenMacros[$objName] = $true
      $macros += @{
        id = "mcr_$($objName -replace '[^a-zA-Z0-9]', '_')"
        name = $objName
      }
    } elseif ($objType -eq -32761 -and -not $seenVba.ContainsKey($objName)) {
      $seenVba[$objName] = $true
      $vbaModules += @{
        id = "vba_$($objName -replace '[^a-zA-Z0-9]', '_')"
        name = $objName
      }
    }
  }
  $sysReader.Close()
} catch { $warnings.Add('MSysObjects: keine vollstaendige Objektliste.') }

$conn.Close()

# Optional Fallback & Layout-Extraktion fuer Formulare & Berichte via Access.Application COM (wenn Access installiert)
function Convert-OleColorToHex([object]$oleColor) {
  try {
    if ($null -eq $oleColor) { return $null }
    $val = [int64]$oleColor
    if ($val -lt 0 -or $val -gt 16777215) { return $null }
    $r = $val -band 0xFF
    $g = ($val -shr 8) -band 0xFF
    $b = ($val -shr 16) -band 0xFF
    return ('#{0:X2}{1:X2}{2:X2}' -f $r, $g, $b)
  } catch { return $null }
}

function Escape-Html([string]$s) {
  if (-not $s) { return '' }
  return $s.Replace('&','&amp;').Replace('<','&lt;').Replace('>','&gt;').Replace('"','&quot;')
}

$accessComAvailable = $false
if (!$env:DBSTUDIO_ACCESS_PASSWORD) {
try {
  $accApp = New-Object -ComObject Access.Application
  $accessComAvailable = $true
  $accApp.AutomationSecurity = 3
  $accApp.Visible = $false
  $accApp.OpenCurrentDatabase($path, $false)

  foreach ($frm in $accApp.CurrentProject.AllForms) {
    $fn = "$($frm.Name)"
    if (-not $fn) { continue }
    $formMeta = @{
      id = "frm_$($fn -replace '[^a-zA-Z0-9]', '_')"
      name = $fn
      sourceTable = $null
      importSource = 'access_com'
      controls = @()
      events = @{}
      html = $null
    }

    try {
      # acDesign = 1, acHidden = 1
      $accApp.DoCmd.OpenForm($fn, 1, $null, $null, 0, 1)
      $fObj = $accApp.Forms.Item($fn)
      $recSrc = "$($fObj.RecordSource)"
      if ($recSrc.Trim()) { $formMeta.sourceTable = $recSrc.Trim() }
      $formCaption = "$($fObj.Caption)"
      $formEvents = @{}
      foreach ($evProp in @('OnLoad','OnOpen','OnCurrent','BeforeUpdate','AfterUpdate','OnClose')) {
        try {
          $evVal = "$($fObj.$evProp)".Trim()
          if ($evVal) { $formEvents[$evProp] = $evVal }
        } catch {}
      }
      if ($formEvents.Count -gt 0) { $formMeta.events = $formEvents }

      $formWidthPx = [Math]::Max(480, [Math]::Round([double]$fObj.Width / 15.0))
      $detailHeightPx = 420
      $detailBg = '#F8FAFC'
      try {
        $det = $fObj.Section(0)
        $detailHeightPx = [Math]::Max(240, [Math]::Round([double]$det.Height / 15.0))
        $hexBg = Convert-OleColorToHex $det.BackColor
        if ($hexBg) { $detailBg = $hexBg }
      } catch {}

      # Collect attached label names first so we don't emit duplicate standalone labels
      $attachedLabelNames = New-Object 'System.Collections.Generic.HashSet[string]'
      $ctrlAttachedCaption = @{}
      foreach ($ctrl in $fObj.Controls) {
        try {
          $cNamePre = "$($ctrl.Name)"
          if ($ctrl.Controls -and $ctrl.Controls.Count -gt 0) {
            foreach ($childCtrl in $ctrl.Controls) {
              if ([int]$childCtrl.ControlType -eq 100) {
                $lblName = "$($childCtrl.Name)"
                $lblCap = ''
                try { $lblCap = "$($childCtrl.Caption)".Trim() } catch {}
                if ($lblName) { [void]$attachedLabelNames.Add($lblName) }
                if ($lblCap -and -not $ctrlAttachedCaption.ContainsKey($cNamePre)) {
                  $ctrlAttachedCaption[$cNamePre] = $lblCap
                }
              }
            }
          }
        } catch {}
      }

      $ctrlList = @()
      $htmlParts = New-Object System.Collections.Generic.List[string]
      $titleText = if ($formCaption.Trim()) { $formCaption.Trim() } else { $fn }
      $htmlParts.Add("<div class=""access-form-canvas"" style=""position:relative;width:${formWidthPx}px;min-height:${detailHeightPx}px;background:${detailBg};font-family:'Segoe UI',Tahoma,sans-serif;border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;"">")
      $htmlParts.Add("<div style=""padding:8px 12px;background:#1e293b;color:#fff;font-weight:600;font-size:13px;"">$(Escape-Html $titleText)</div>")
      $htmlParts.Add("<div style=""position:relative;width:100%;height:${detailHeightPx}px;"">")

      foreach ($ctrl in $fObj.Controls) {
        $cType = [int]$ctrl.ControlType
        $cName = "$($ctrl.Name)"
        if ($cType -eq 100 -and $attachedLabelNames.Contains($cName)) { continue }
        $x = [Math]::Round([double]$ctrl.Left / 15.0)
        $y = [Math]::Round([double]$ctrl.Top / 15.0)
        $w = [Math]::Max(24, [Math]::Round([double]$ctrl.Width / 15.0))
        $h = [Math]::Max(18, [Math]::Round([double]$ctrl.Height / 15.0))
        $cap = ''
        $src = ''
        $fg = '#0f172a'
        $bg = '#ffffff'
        $fSize = 12
        $rowSrc = ''
        $rowSrcType = ''
        $boundCol = 1
        $colCount = 1
        $srcObj = ''
        $linkMaster = ''
        $linkChild = ''
        $parentName = ''
        $pageCaptions = @()
        $ctrlEvents = @{}

        try { $cap = "$($ctrl.Caption)" } catch {}
        try { $src = "$($ctrl.ControlSource)" } catch {}
        try { $hfg = Convert-OleColorToHex $ctrl.ForeColor; if ($hfg) { $fg = $hfg } } catch {}
        try { $hbg = Convert-OleColorToHex $ctrl.BackColor; if ($hbg) { $bg = $hbg } } catch {}
        try { if ([int]$ctrl.FontSize -gt 0) { $fSize = [Math]::Round([double]$ctrl.FontSize * 1.25) } } catch {}
        try {
          if ($ctrl.Parent -and $ctrl.Parent.Name -and $ctrl.Parent.Name -ne $fn) {
            $parentName = "$($ctrl.Parent.Name)"
          }
        } catch {}

        if ($cType -eq 111 -or $cType -eq 110) {
          try { $rowSrc = "$($ctrl.RowSource)" } catch {}
          try { $rowSrcType = "$($ctrl.RowSourceType)" } catch {}
          try { $boundCol = [int]$ctrl.BoundColumn } catch {}
          try { $colCount = [int]$ctrl.ColumnCount } catch {}
        }
        if ($cType -eq 112) {
          try { $srcObj = "$($ctrl.SourceObject)" } catch {}
          try { $linkMaster = "$($ctrl.LinkMasterFields)" } catch {}
          try { $linkChild = "$($ctrl.LinkChildFields)" } catch {}
        }
        if ($cType -eq 123) {
          try {
            foreach ($pg in $ctrl.Pages) {
              $pgCap = ''
              try { $pgCap = "$($pg.Caption)" } catch {}
              $pageCaptions += if ($pgCap.Trim()) { $pgCap.Trim() } else { "$($pg.Name)" }
            }
          } catch {}
        }
        foreach ($evProp in @('OnClick','AfterUpdate','BeforeUpdate','OnChange','OnDblClick')) {
          try {
            $evVal = "$($ctrl.$evProp)".Trim()
            if ($evVal) { $ctrlEvents[$evProp] = $evVal }
          } catch {}
        }

        $ctrlItem = @{
          name = $cName
          controlType = $cType
          x = $x
          y = $y
          width = $w
          height = $h
          caption = $cap
          controlSource = $src
          foreColor = $fg
          backColor = $bg
          fontSize = $fSize
        }
        if ($ctrlAttachedCaption.ContainsKey($cName)) { $ctrlItem.attachedLabel = $ctrlAttachedCaption[$cName] }
        if ($rowSrc.Trim()) { $ctrlItem.rowSource = $rowSrc.Trim() }
        if ($rowSrcType.Trim()) { $ctrlItem.rowSourceType = $rowSrcType.Trim() }
        if ($cType -eq 111 -or $cType -eq 110) {
          $ctrlItem.boundColumn = $boundCol
          $ctrlItem.columnCount = $colCount
        }
        if ($srcObj.Trim()) { $ctrlItem.sourceObject = $srcObj.Trim() }
        if ($linkMaster.Trim()) { $ctrlItem.linkMasterFields = $linkMaster.Trim() }
        if ($linkChild.Trim()) { $ctrlItem.linkChildFields = $linkChild.Trim() }
        if ($parentName) { $ctrlItem.parentName = $parentName }
        if ($pageCaptions.Count -gt 0) { $ctrlItem.pageCaptions = $pageCaptions }
        if ($ctrlEvents.Count -gt 0) { $ctrlItem.events = $ctrlEvents }

        $ctrlList += $ctrlItem

        $posStyle = "position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;font-size:${fSize}px;box-sizing:border-box;"
        # 100=Label, 109=TextBox, 104=CommandButton, 106=CheckBox, 110=ListBox, 111=ComboBox, 101=Rectangle, 102=Line
        if ($cType -eq 100) {
          $htmlParts.Add("<label style=""$posStyle;color:$fg;display:flex;align-items:center;"">$(Escape-Html $cap)</label>")
        } elseif ($cType -eq 104) {
          $btnLabel = if ($cap) { $cap } else { $cName }
          $htmlParts.Add("<button type=""button"" style=""$posStyle;background:#e2e8f0;color:$fg;border:1px solid #94a3b8;border-radius:4px;cursor:pointer;"">$(Escape-Html $btnLabel)</button>")
        } elseif ($cType -eq 106) {
          $htmlParts.Add("<label style=""$posStyle;color:$fg;display:flex;align-items:center;gap:6px;""><input type=""checkbox"" data-field=""$(Escape-Html $src)"" /> <span>$(Escape-Html $cap)</span></label>")
        } elseif ($cType -eq 111 -or $cType -eq 110) {
          $htmlParts.Add("<select data-field=""$(Escape-Html $src)"" style=""$posStyle;background:$bg;color:$fg;border:1px solid #94a3b8;border-radius:3px;padding:0 4px;""><option>$(Escape-Html $src)</option></select>")
        } elseif ($cType -eq 101) {
          $htmlParts.Add("<div style=""$posStyle;border:1px solid #cbd5e1;background:transparent;""></div>")
        } elseif ($cType -eq 109) {
          if ($h -gt 38) {
            $htmlParts.Add("<textarea data-field=""$(Escape-Html $src)"" placeholder=""$(Escape-Html $src)"" style=""$posStyle;background:$bg;color:$fg;border:1px solid #94a3b8;border-radius:3px;padding:4px;resize:none;""></textarea>")
          } else {
            $htmlParts.Add("<input type=""text"" data-field=""$(Escape-Html $src)"" placeholder=""$(Escape-Html $src)"" style=""$posStyle;background:$bg;color:$fg;border:1px solid #94a3b8;border-radius:3px;padding:0 6px;"" />")
          }
        }
      }
      $htmlParts.Add("</div></div>")

      $formMeta.controls = $ctrlList
      $formMeta.html = ($htmlParts -join "`n")
      $formMeta.widthPx = $formWidthPx
      $formMeta.heightPx = $detailHeightPx
      $formMeta.backColor = $detailBg
      $formMeta.caption = $titleText
      $accApp.DoCmd.Close(2, $fn, 2)
    } catch {}

    $existingIdx = -1
    for ($i = 0; $i -lt $forms.Count; $i++) {
      if ($forms[$i].name -eq $fn) { $existingIdx = $i; break }
    }
    if ($existingIdx -ge 0) {
      $forms[$existingIdx] = $formMeta
    } else {
      $seenForms[$fn] = $true
      $forms += $formMeta
    }
  }

  foreach ($rpt in $accApp.CurrentProject.AllReports) {
    $rn = "$($rpt.Name)"
    if ($rn -and -not $seenReports.ContainsKey($rn)) {
      $seenReports[$rn] = $true
      $reports += @{
        id = "rpt_$($rn -replace '[^a-zA-Z0-9]', '_')"
        name = $rn
        sourceTable = $null
      }
    }
  }

  foreach ($mcr in $accApp.CurrentProject.AllMacros) {
    $mn = "$($mcr.Name)"
    if ($mn -and -not $seenMacros.ContainsKey($mn)) {
      $seenMacros[$mn] = $true
      $macros += @{
        id = "mcr_$($mn -replace '[^a-zA-Z0-9]', '_')"
        name = $mn
      }
    }
  }

  foreach ($mod in $accApp.CurrentProject.AllModules) {
    $vn = "$($mod.Name)"
    if ($vn -and -not $seenVba.ContainsKey($vn)) {
      $seenVba[$vn] = $true
      $vbaModules += @{
        id = "vba_$($vn -replace '[^a-zA-Z0-9]', '_')"
        name = $vn
      }
    }
  }
} catch {
  if (-not $accessComAvailable) {
    $warnings.Add('Microsoft Access ist auf diesem Rechner nicht installiert: Formular-Layouts koennen nicht direkt aus .accdb/.mdb ausgelesen werden (nutzen Sie alternativ den SaveAsText-.txt-Import).')
  } else {
    $warnings.Add('Formularlayout nicht vollstaendig lesbar.')
  }
}
finally { if ($accApp) { try { $accApp.Quit() } catch {} } }
}

if ($ambiguousMidnightCols.Count -gt 0) {
  $colList = ($ambiguousMidnightCols | Sort-Object) -join ', '
  $warnings.Add("Datum/Mitternacht ohne Formatmetadaten ($colList): Werte um 00:00:00 wurden verlustfrei als Zeitstempel erhalten.")
}

$metadata = @{
  provider = $usedProvider
  accessComAvailable = $accessComAvailable
  tableCount = $tableCount
  relationshipCount = $relationships.Count
  queryCount = $queries.Count
  formCount = $forms.Count
  reportCount = $reports.Count
  macroCount = $macros.Count
  vbaModuleCount = $vbaModules.Count
  warnings = $warnings.ToArray()
  relationships = $relationships
  queries = $queries
  forms = $forms
  reports = $reports
  macros = $macros
  vbaModules = $vbaModules
}
$out.Write('],' + ($metadata | ConvertTo-Json -Depth 8 -Compress).Substring(1))
$out.Flush()
