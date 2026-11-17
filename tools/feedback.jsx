import React from 'react';
import {createRoot} from 'react-dom/client';
import {Agentation} from 'agentation';

// This entry point is bundled only into the separate feedback extension.
// Omit endpoint: annotations stay local until explicitly copied by the user.
if (process.env.NODE_ENV === 'development') {
    const mount = document.createElement('div');
    mount.id = 'steady-development-feedback';
    document.body.append(mount);
    createRoot(mount).render(<Agentation />);
}
