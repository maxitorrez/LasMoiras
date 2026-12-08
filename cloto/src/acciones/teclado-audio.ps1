# Las Moiras - ayudante de teclas multimedia y microfono (acciones-v1 2). Proceso permanente.
# Lee una orden por linea en stdin y contesta una linea JSON. Solo ordenes fijas; cualquier otra -> error.
# Al cerrarse stdin (Cloto murio) ReadLine devuelve null y el proceso termina: no queda huerfano.
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
namespace Moiras {
  public static class Teclas {
    [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
    public static void Pulsar(byte vk) {
      keybd_event(vk, 0, 1, UIntPtr.Zero);   // KEYEVENTF_EXTENDEDKEY
      keybd_event(vk, 0, 3, UIntPtr.Zero);   // EXTENDEDKEY | KEYUP
    }
  }
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumerator {}
  [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDeviceEnumerator {
    int EnumAudioEndpoints();
    [PreserveSig] int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice dev);
  }
  [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDevice {
    [PreserveSig] int Activate(ref Guid iid, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o);
  }
  [Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioEndpointVolume {
    int RegisterControlChangeNotify(); int UnregisterControlChangeNotify(); int GetChannelCount();
    int SetMasterVolumeLevel(); int SetMasterVolumeLevelScalar(); int GetMasterVolumeLevel(); int GetMasterVolumeLevelScalar();
    int SetChannelVolumeLevel(); int SetChannelVolumeLevelScalar(); int GetChannelVolumeLevel(); int GetChannelVolumeLevelScalar();
    [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid ctx);
    [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
  }
  public static class Mic {
    static IAudioEndpointVolume Volumen() {
      var en = (IMMDeviceEnumerator)new MMDeviceEnumerator();
      IMMDevice dev;
      // eCapture = 1, eConsole = 0: el microfono predeterminado de Windows
      if (en.GetDefaultAudioEndpoint(1, 0, out dev) != 0 || dev == null) throw new Exception("sin microfono predeterminado");
      var iid = typeof(IAudioEndpointVolume).GUID; object o;
      Marshal.ThrowExceptionForHR(dev.Activate(ref iid, 23, IntPtr.Zero, out o));   // CLSCTX_ALL
      return (IAudioEndpointVolume)o;
    }
    public static bool Silenciado() { bool m; Marshal.ThrowExceptionForHR(Volumen().GetMute(out m)); return m; }
    public static bool Alternar() {
      var v = Volumen(); bool m; Marshal.ThrowExceptionForHR(v.GetMute(out m));
      var g = Guid.Empty; Marshal.ThrowExceptionForHR(v.SetMute(!m, ref g));
      Marshal.ThrowExceptionForHR(v.GetMute(out m)); return m;
    }
  }
}
'@

function Responder([string]$json) { [Console]::Out.WriteLine($json); [Console]::Out.Flush() }
$bool = @{ $true = 'true'; $false = 'false' }

while ($null -ne ($linea = [Console]::In.ReadLine())) {
  try {
    if ($linea -match '^tecla (17[3-9])$') {
      [Moiras.Teclas]::Pulsar([byte]$Matches[1]); Responder '{"ok":true}'
    } elseif ($linea -eq 'mic alternar') {
      Responder ('{"ok":true,"silenciado":' + $bool[[Moiras.Mic]::Alternar()] + '}')
    } elseif ($linea -eq 'mic estado') {
      Responder ('{"ok":true,"silenciado":' + $bool[[Moiras.Mic]::Silenciado()] + '}')
    } else {
      Responder '{"ok":false,"error":"orden desconocida"}'
    }
  } catch {
    # Codigos fijos (ASCII); Cloto los traduce. Nunca el texto de la excepcion: podria romper el JSON.
    if ($_.Exception.InnerException.Message -eq 'sin microfono predeterminado') { Responder '{"ok":false,"error":"sin-microfono"}' }
    else { Responder '{"ok":false,"error":"fallo-pc"}' }
  }
}
