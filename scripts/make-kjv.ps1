param([Parameter(Mandatory)][string]$Vpl, [string]$Out)
if (-not $Out) { $Out = Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) "..\web\bible\kjv.json" }
# Makes web/bible/kjv.json (the built-in Bible) from eBible.org's King James Version, which is public domain:
#   https://ebible.org/Scriptures/eng-kjv_vpl.zip  ->  eng-kjv_vpl.txt (one verse per line: "GEN 1:1 In the beginning ...")
#   powershell -File scripts\make-kjv.ps1 -Vpl path\to\eng-kjv_vpl.txt
# Keeps the 66 books (the file also has the Apocrypha) and drops the [ ] around the words the KJV prints in italics.
# Output: {"name","short","source","books":[{"id":"GEN","n":"Genesis","c":[["verse 1","verse 2",...],...]},...]}
$ErrorActionPreference = 'Stop'
$names = [ordered]@{GEN='Genesis';EXO='Exodus';LEV='Leviticus';NUM='Numbers';DEU='Deuteronomy';JOS='Joshua';JDG='Judges';RUT='Ruth';'1SA'='1 Samuel';'2SA'='2 Samuel';'1KI'='1 Kings';'2KI'='2 Kings';'1CH'='1 Chronicles';'2CH'='2 Chronicles';EZR='Ezra';NEH='Nehemiah';EST='Esther';JOB='Job';PSA='Psalms';PRO='Proverbs';ECC='Ecclesiastes';SOL='Song of Solomon';ISA='Isaiah';JER='Jeremiah';LAM='Lamentations';EZE='Ezekiel';DAN='Daniel';HOS='Hosea';JOE='Joel';AMO='Amos';OBA='Obadiah';JON='Jonah';MIC='Micah';NAH='Nahum';HAB='Habakkuk';ZEP='Zephaniah';HAG='Haggai';ZEC='Zechariah';MAL='Malachi';MAT='Matthew';MAR='Mark';LUK='Luke';JOH='John';ACT='Acts';ROM='Romans';'1CO'='1 Corinthians';'2CO'='2 Corinthians';GAL='Galatians';EPH='Ephesians';PHI='Philippians';COL='Colossians';'1TH'='1 Thessalonians';'2TH'='2 Thessalonians';'1TI'='1 Timothy';'2TI'='2 Timothy';TIT='Titus';PHM='Philemon';HEB='Hebrews';JAM='James';'1PE'='1 Peter';'2PE'='2 Peter';'1JO'='1 John';'2JO'='2 John';'3JO'='3 John';JUD='Jude';REV='Revelation'}
$books = @{}; foreach ($k in $names.Keys) { $books[$k] = New-Object 'System.Collections.Generic.List[System.Collections.Generic.List[string]]' }
foreach ($line in [IO.File]::ReadLines((Resolve-Path $Vpl), [Text.Encoding]::UTF8)) {
  if ($line -notmatch '^(\S+) (\d+):(\d+) (.*)$') { continue }
  $b = $Matches[1]; if (-not $books.ContainsKey($b)) { continue }
  $c = [int]$Matches[2]; $v = [int]$Matches[3]
  $t = ($Matches[4] -replace '[\[\]]', '' -replace ([string][char]182 + '\s*'), '' -replace '\s+', ' ').Trim()
  $chs = $books[$b]; while ($chs.Count -lt $c) { $chs.Add((New-Object 'System.Collections.Generic.List[string]')) }
  $vs = $chs[$c - 1]; while ($vs.Count -lt $v - 1) { $vs.Add('') }; $vs.Add($t)
}
$sb = New-Object Text.StringBuilder
function Add-Json([string]$s) { [void]$sb.Append('"').Append(($s -replace '\\', '\\' -replace '"', '\"')).Append('"') }
[void]$sb.Append('{"name":"King James Version","short":"KJV","source":"eBible.org eng-kjv, public domain","books":[')
$first = $true
foreach ($k in $names.Keys) {
  if (-not $first) { [void]$sb.Append(',') }; $first = $false
  [void]$sb.Append('{"id":"').Append($k).Append('","n":"').Append($names[$k]).Append('","c":[')
  $ci = 0; foreach ($ch in $books[$k]) { if ($ci++) { [void]$sb.Append(',') }; [void]$sb.Append('['); $vi = 0; foreach ($v in $ch) { if ($vi++) { [void]$sb.Append(',') }; Add-Json $v }; [void]$sb.Append(']') }
  [void]$sb.Append(']}')
}
[void]$sb.Append(']}')
New-Item -ItemType Directory -Force (Split-Path $Out) | Out-Null
[IO.File]::WriteAllText($Out, $sb.ToString(), (New-Object Text.UTF8Encoding $false))
$n = 0; foreach ($k in $names.Keys) { foreach ($ch in $books[$k]) { $n += $ch.Count } }
"$Out : $([int]((Get-Item $Out).Length / 1KB)) KB, $($names.Count) books, $n verses"
