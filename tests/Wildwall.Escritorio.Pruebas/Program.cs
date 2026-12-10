using Wildwall.Escritorio.Pruebas;
using Wildwall.Pruebas;

if (args.Contains("--diagnostico")) return Diagnostico.Correr();
return Corredor.Correr(typeof(Diagnostico).Assembly, args);
