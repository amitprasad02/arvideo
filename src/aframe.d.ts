// Type definitions for A-Frame JSX elements
import 'react';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'a-scene': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        'mindar-image'?: string;
        'color-space'?: string;
        renderer?: string;
        'vr-mode-ui'?: string;
        'device-orientation-permission-ui'?: string;
      };
      'a-assets': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement>;
      'a-camera': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        position?: string;
        'look-controls'?: string;
      };
      'a-entity': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        'mindar-image-target'?: string;
      };
      'a-video': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        src?: string;
        position?: string;
        height?: string | number;
        width?: string | number;
        rotation?: string;
      };
    }
  }
}

