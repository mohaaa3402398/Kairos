/* Lanceur de Kairos.app : démarre le Python embarqué dans le processus de l'app,
   pour que le Dock et les menus portent son nom et son icône. */
#include <Python/Python.h>
#include <libgen.h>
#include <limits.h>
#include <mach-o/dyld.h>
#include <stdlib.h>

static void check(PyStatus status) {
    if (PyStatus_Exception(status)) Py_ExitStatusException(status);
}

int main(int argc, char **argv) {
    char raw[PATH_MAX], real[PATH_MAX], home[PATH_MAX + 64], script[PATH_MAX + 64];
    uint32_t size = sizeof(raw);
    if (_NSGetExecutablePath(raw, &size) != 0 || !realpath(raw, real)) return 1;
    const char *contents = dirname(dirname(real));
    snprintf(home, sizeof(home), "%s/Frameworks/Python3.framework/Versions/3.9", contents);
    snprintf(script, sizeof(script), "%s/Resources/app/app.py", contents);

    PyPreConfig pre;
    PyPreConfig_InitPythonConfig(&pre);
    pre.use_environment = 0;
    pre.utf8_mode = 1;
    check(Py_PreInitialize(&pre));

    PyConfig config;
    PyConfig_InitPythonConfig(&config);
    config.use_environment = 0;
    config.user_site_directory = 0;
    config.write_bytecode = 0;
    config.parse_argv = 0;
    check(PyConfig_SetBytesString(&config, &config.home, home));
    check(PyConfig_SetBytesString(&config, &config.program_name, real));
    check(PyConfig_SetBytesString(&config, &config.run_filename, script));
    argv[0] = script;
    check(PyConfig_SetBytesArgv(&config, argc, argv));
    check(Py_InitializeFromConfig(&config));
    PyConfig_Clear(&config);
    return Py_RunMain();
}
