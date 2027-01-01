// The worker of the update helper checks. The query of its URL gives the version, as a release of an application does.
importScripts('../../../src/offline/worker.js');

mughamOffline.serve(self, { version: new URL(location.href).searchParams.get('version'), files: ['page.html'] });
