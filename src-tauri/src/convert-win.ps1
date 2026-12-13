param([string]$Src, [string]$Out)
# Windows: turns a presentation into slide pictures 001.png, 002.png, ... in $Out (the app runs this, see slides.rs).
#   PowerPoint files (.pptx .ppt .pptm .ppsx .pps .odp): PowerPoint's own export (PowerPoint must be installed).
#   PDF: Windows' own PDF renderer (Windows.Data.Pdf), no other program needed.
# Prints "SLIDES n" when done, or "ERROR text".
$ErrorActionPreference = 'Stop'
try {
  $ext = [IO.Path]::GetExtension($Src).ToLower()
  New-Item -ItemType Directory -Force $Out | Out-Null
  if ($ext -eq '.pdf') {
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $ms = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
    $opM = $ms | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
    $actM = $ms | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' } | Select-Object -First 1
    function Wait-Op($op, [Type]$t) { $task = $opM.MakeGenericMethod($t).Invoke($null, @($op)); $task.Wait(); return $task.Result }
    function Wait-Act($a) { $task = $actM.Invoke($null, @($a)); $task.Wait() }
    [void][Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
    [void][Windows.Storage.StorageFolder, Windows.Storage, ContentType = WindowsRuntime]
    [void][Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime]
    [void][Windows.Storage.Streams.IRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
    $file = Wait-Op ([Windows.Storage.StorageFile]::GetFileFromPathAsync($Src)) ([Windows.Storage.StorageFile])
    $doc = Wait-Op ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($file)) ([Windows.Data.Pdf.PdfDocument])
    $folder = Wait-Op ([Windows.Storage.StorageFolder]::GetFolderFromPathAsync((Resolve-Path $Out).Path)) ([Windows.Storage.StorageFolder])
    for ($i = 0; $i -lt $doc.PageCount; $i++) {
      $page = $doc.GetPage($i)
      $w = $page.Size.Width; $h = $page.Size.Height; $k = [Math]::Min(1920 / $w, 1080 / $h)
      $opt = New-Object Windows.Data.Pdf.PdfPageRenderOptions
      $opt.DestinationWidth = [uint32][Math]::Round($w * $k); $opt.DestinationHeight = [uint32][Math]::Round($h * $k)
      $f = Wait-Op ($folder.CreateFileAsync(('{0:000}.png' -f ($i + 1)), [Windows.Storage.CreationCollisionOption]::ReplaceExisting)) ([Windows.Storage.StorageFile])
      $st = Wait-Op ($f.OpenAsync([Windows.Storage.FileAccessMode]::ReadWrite)) ([Windows.Storage.Streams.IRandomAccessStream])
      Wait-Act ($page.RenderToStreamAsync($st, $opt))
      $st.Dispose(); $page.Dispose()
    }
    "SLIDES $($doc.PageCount)"
  }
  elseif ('.pptx', '.ppt', '.pptm', '.ppsx', '.pps', '.odp' -contains $ext) {
    try { $pp = New-Object -ComObject PowerPoint.Application } catch { throw 'PowerPoint is not installed on this computer: save the presentation as PDF and import that.' }
    $open = $pp.Presentations.Count
    $p = $pp.Presentations.Open($Src, -1, 0, 0)   # read-only, no window
    $sw = $p.PageSetup.SlideWidth; $sh = $p.PageSetup.SlideHeight; $k = [Math]::Min(1920 / $sw, 1080 / $sh)
    $tmp = Join-Path $Out '_export'
    $p.Export($tmp, 'PNG', [int][Math]::Round($sw * $k), [int][Math]::Round($sh * $k))
    $n = $p.Slides.Count
    $p.Close()
    [void][Runtime.InteropServices.Marshal]::ReleaseComObject($p); $p = $null
    if ($open -eq 0) { $pp.Quit() }   # PowerPoint was not open before: close it again
    [void][Runtime.InteropServices.Marshal]::ReleaseComObject($pp); $pp = $null
    [GC]::Collect(); [GC]::WaitForPendingFinalizers()
    # PowerPoint names them Slide1.PNG ... Slide10.PNG (in the language of PowerPoint): number them in slide order
    $i = 0
    Get-ChildItem $tmp -File | Sort-Object { [int]('0' + ($_.BaseName -replace '\D', '')) } | ForEach-Object { $i++; Move-Item $_.FullName (Join-Path $Out ('{0:000}.png' -f $i)) -Force }
    Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
    "SLIDES $i"
  }
  else { throw "Cannot open $ext files here: use PowerPoint, PDF, or a folder of pictures." }
} catch { "ERROR $($_.Exception.Message)" }
