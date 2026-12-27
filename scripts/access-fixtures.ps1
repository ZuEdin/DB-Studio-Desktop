# Windows PowerShell, Microsoft Access Database Engine (DAO 12)
param([string]$OutputDirectory = 'access-check.local')
$ErrorActionPreference = 'Stop'
$folder = [IO.Directory]::CreateDirectory((Join-Path (Get-Location) $OutputDirectory)).FullName
$engine = New-Object -ComObject DAO.DBEngine.120
foreach ($ext in 'mdb','accdb') {
  $target = Join-Path $folder "Members.$ext"
  if (Test-Path -LiteralPath $target) { throw "File exists: $target" }
  $version = if ($ext -eq 'mdb') { 64 } else { 128 }
  $db = $engine.CreateDatabase($target, ';LANGID=0x0409;CP=1252;COUNTRY=0', $version)
  try {
    $db.Execute("CREATE TABLE Members501 (ID LONG PRIMARY KEY, Cents LONG)")
    $ws = $engine.Workspaces.Item(0)
    $ws.BeginTrans()
    try {
      $db.Execute("CREATE TABLE Members10001 (ID LONG PRIMARY KEY, Cents LONG)")
      $rs = $db.OpenRecordset('Members10001', 1)
      $id = $rs.Fields.Item(0)
      $amount = $rs.Fields.Item(1)
      for ($i=1; $i -le 10001; $i++) {
        $rs.AddNew()
        $id.Value = $i
        $amount.Value = 17*$i-42
        $rs.Update()
      }
      $rs.Close()
      foreach ($n in 501,0,499,500) {
        if ($n -ne 501) { $db.Execute("CREATE TABLE Members$n (ID LONG PRIMARY KEY, Cents LONG)") }
        $db.Execute("INSERT INTO Members$n SELECT * FROM Members10001 WHERE ID <= $n",128)
      }
      $ws.CommitTrans()
    } catch { $ws.Rollback(); throw }
    $db.Execute("CREATE TABLE Orders (OrderID LONG PRIMARY KEY, MemberID LONG, Cents LONG, CONSTRAINT MemberOrders FOREIGN KEY (MemberID) REFERENCES Members501 (ID))")
    $db.Execute("INSERT INTO Orders VALUES (1,2,100001)")
    $db.Execute("INSERT INTO Orders VALUES (2,2,200000)")
    $db.Execute("INSERT INTO Orders VALUES (3,1,100000)")
    $query = $db.CreateQueryDef('LargeOrders','SELECT m.ID, Sum(o.Cents) AS TotalCents FROM Members501 AS m INNER JOIN Orders AS o ON m.ID=o.MemberID WHERE o.Cents > 100000 GROUP BY m.ID')
    $result = $query.OpenRecordset()
    if ($result.Fields.Item(0).Value -ne 2 -or $result.Fields.Item(1).Value -ne 300001) { throw 'Unexpected query result' }
    $result.MoveNext()
    if (!$result.EOF) { throw 'Unexpected extra row' }
    $result.Close()
    $db.Execute("CREATE TABLE Samples (CustomerNr LONG, Paid CURRENCY, Stamp DATETIME)")
    $db.Execute("INSERT INTO Samples VALUES (7,-123.4567,#12/26/2026 14:35:42#)")
    $db.Execute("INSERT INTO Samples VALUES (7,0,#03/29/2026 00:00:00#)")
    $db.Execute("INSERT INTO Samples VALUES (7,NULL,#14:35:42#)")
  } finally { $db.Close() }
  Write-Output $target
}
$locked = Join-Path $folder 'Protected.mdb'
if (Test-Path -LiteralPath $locked) { throw "File exists: $locked" }
$db = $engine.CreateDatabase($locked, ';LANGID=0x0409;CP=1252;COUNTRY=0;PWD=fixture', 64)
try { $db.Execute("CREATE TABLE TestData (ID LONG)") } finally { $db.Close() }
