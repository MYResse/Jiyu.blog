Set sh = CreateObject("WScript.Shell")
home = sh.ExpandEnvironmentStrings("%USERPROFILE%")
node = home & "\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
Set fso = CreateObject("Scripting.FileSystemObject")
If Not fso.FileExists(node) Then node = "C:\Program Files\nodejs\node.exe"
sh.CurrentDirectory = "E:\Jiyusflower\blog"
sh.Run """" & node & """ ""E:\Jiyusflower\blog\tools\watch.mjs""", 0, False
