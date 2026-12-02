import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { AppComponent } from './app/app';

// Los correos del editor de contenido (invitación, recuperación, confirmación) llegan a la portada con un token:
// se reenvían a /admin/, donde está el editor.
if (/^#(invite|recovery|confirmation|email_change)_token=/.test(location.hash)) {
  location.replace(`/admin/${location.hash}`);
} else {
  bootstrapApplication(AppComponent, appConfig).catch((err) => console.error(err));
}
