-- Mac: turns a presentation into slide pictures 001.png, 002.png, ... (the app runs this, see slides.rs)
--   osascript convert-mac.applescript SOURCE OUTFOLDER
--   PDF: macOS's own PDF reader (PDFKit). Keynote, PowerPoint and OpenDocument files: Keynote's own export (Keynote must be installed).
-- Prints "SLIDES n" when done, or "ERROR text".
use AppleScript version "2.4"
use framework "Foundation"
use framework "AppKit"
use framework "Quartz"
use scripting additions

on run argv
	try
		set src to item 1 of argv
		set outDir to item 2 of argv
		do shell script "mkdir -p " & quoted form of outDir
		set ext to do shell script "f=" & quoted form of src & "; echo \"${f##*.}\" | tr '[:upper:]' '[:lower:]'"
		if ext is "pdf" then
			set doc to current application's PDFDocument's alloc()'s initWithURL:(current application's NSURL's fileURLWithPath:src)
			if doc is missing value then return "ERROR Cannot read this PDF."
			set n to (doc's pageCount()) as integer
			repeat with i from 0 to n - 1
				set pg to (doc's pageAtIndex:i)
				set b to (pg's boundsForBox:(current application's kPDFDisplayBoxMediaBox))
				try
					set w to (width of |size| of b) as real
					set h to (height of |size| of b) as real
				on error
					set w to (item 1 of item 2 of b) as real
					set h to (item 2 of item 2 of b) as real
				end try
				set k to 1920 / w
				if 1080 / h < k then set k to 1080 / h
				set img to (pg's thumbnailOfSize:{width:(w * k), height:(h * k)} forBox:(current application's kPDFDisplayBoxMediaBox))
				set rep to (current application's NSBitmapImageRep's imageRepWithData:(img's TIFFRepresentation()))
				set png to (rep's representationUsingType:(current application's NSBitmapImageFileTypePNG) |properties|:(current application's NSDictionary's dictionary()))
				set nm to text -3 thru -1 of ("00" & (i + 1))
				(png's writeToFile:(outDir & "/" & nm & ".png") atomically:true)
			end repeat
			return "SLIDES " & n
		else if ext is in {"key", "pptx", "ppt", "pptm", "ppsx", "pps", "odp"} then
			set tmp to outDir & "/_export"
			do shell script "mkdir -p " & quoted form of tmp
			tell application "Keynote"
				set d to open (POSIX file src)
				export d to (POSIX file tmp) as slide images with properties {image format:PNG, skipped slides:false}
				close d saving no
			end tell
			-- Keynote names them <name>.001.png ...: number them in slide order
			return "SLIDES " & (do shell script "cd " & quoted form of tmp & " && i=0; for f in *.png *.PNG; do [ -e \"$f\" ] || continue; i=$((i+1)); mv \"$f\" \"../$(printf %03d $i).png\"; done; cd .. && rm -rf _export; echo $i")
		else
			return "ERROR Cannot open ." & ext & " files: use Keynote, PowerPoint, PDF, or a folder of pictures."
		end if
	on error e
		return "ERROR " & e
	end try
end run
