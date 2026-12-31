import { LanguageCode } from '../types';

export const LANGUAGE_LABELS: Record<LanguageCode, string> = {
  en: 'English',
  hi: 'हिन्दी',
  hn: 'Hinglish',
  es: 'Español',
  fr: 'Français',
};

export interface Translations {
  nav: {
    models: string;
    compare: string;
    quiz: string;
    charging: string;
    admin: string;
    bookRide: string;
  };
  hero: {
    exploreCatalog: string;
    takeQuiz: string;
    startingPrice: string;
    topRange: string;
    runningCost: string;
    warranty: string;
  };
  sections: {
    catalogTitle: string;
    catalogSub: string;
    compareTitle: string;
    compareSub: string;
    quizTitle: string;
    quizSub: string;
    stationsTitle: string;
    stationsSub: string;
    appTitle: string;
    appSub: string;
    adminTitle: string;
    adminSub: string;
  };
  actions: {
    all: string;
    lowSpeed: string;
    highSpeed: string;
    searchPlaceholder: string;
    compareAdd: string;
    compareAdded: string;
    viewDetails: string;
    bookTestRide: string;
    downloadOfflineMap: string;
    offlineReady: string;
    getDirections: string;
    copyLink: string;
    copied: string;
    installApp: string;
    signInGoogle: string;
    signOut: string;
    darkMode: string;
    lightMode: string;
    close: string;
    submit: string;
  };
  labels: {
    noLicense: string;
    licenseReq: string;
    inStock: string;
    outOfStock: string;
    emiFrom: string;
    perKm: string;
    range: string;
    topSpeed: string;
    battery: string;
    chargingTime: string;
    reviews: string;
    festivalCountdown: string;
    festivalToday: string;
  };
}

export const I18N: Record<LanguageCode, Translations> = {
  en: {
    nav: {
      models: 'Models',
      compare: 'Compare',
      quiz: 'EV Quiz',
      charging: 'Charging',
      admin: 'Admin',
      bookRide: 'Book Ride',
    },
    hero: {
      exploreCatalog: 'Explore Catalog',
      takeQuiz: 'Find My EV',
      startingPrice: 'Starting Price',
      topRange: 'Peak Range',
      runningCost: 'Running Cost',
      warranty: 'Battery Warranty',
    },
    sections: {
      catalogTitle: 'Electric Scooter Lineup',
      catalogSub: 'Filter by category, range, or budget.',
      compareTitle: 'Side-by-Side Comparison',
      compareSub: 'Compare up to three Electrino EV models across price, range, charging time, and EMI.',
      quizTitle: 'Find Your Ideal EV',
      quizSub: 'Answer four quick questions about your daily route for a personalized match.',
      stationsTitle: 'Charging Stations & Offline Map',
      stationsSub: 'Interactive Kotdwara & corridor map with cached offline tiles and rider reviews.',
      appTitle: 'Install the App',
      appSub: 'Install the Electrino EV app directly on your phone or desktop for fast offline access.',
      adminTitle: 'Sign In',
      adminSub: '',
    },
    actions: {
      all: 'All Models',
      lowSpeed: 'Non-RTO Models',
      highSpeed: 'RTO Models',
      searchPlaceholder: 'Search model, battery, range...',
      compareAdd: 'Compare',
      compareAdded: 'In Compare',
      viewDetails: 'Details & EMI',
      bookTestRide: 'Book Test Ride',
      downloadOfflineMap: 'Cache Map Offline',
      offlineReady: 'Offline Cached',
      getDirections: 'Directions',
      copyLink: 'Copy Share Link',
      copied: 'Copied',
      installApp: 'Install App',
      signInGoogle: 'Sign in with Google',
      signOut: 'Sign Out',
      darkMode: 'Dark',
      lightMode: 'Light',
      close: 'Close',
      submit: 'Submit',
    },
    labels: {
      noLicense: 'No License / RTO',
      licenseReq: 'License Required',
      inStock: 'In Stock',
      outOfStock: 'Waitlist',
      emiFrom: 'EMI from',
      perKm: '/km',
      range: 'Range',
      topSpeed: 'Top Speed',
      battery: 'Battery',
      chargingTime: 'Charge Time',
      reviews: 'Reviews',
      festivalCountdown: 'days to',
      festivalToday: 'Today is',
    },
  },
  hi: {
    nav: {
      models: 'मॉडल्स',
      compare: 'तुलना',
      quiz: 'EV क्विज़',
      charging: 'चार्जिंग',
      admin: 'एडमिन',
      bookRide: 'राइड बुक करें',
    },
    hero: {
      exploreCatalog: 'सभी मॉडल देखें',
      takeQuiz: 'सही स्कूटर चुनें',
      startingPrice: 'शुरुआती कीमत',
      topRange: 'अधिकतम रेंज',
      runningCost: 'खर्च प्रति किमी',
      warranty: 'बैटरी वारंटी',
    },
    sections: {
      catalogTitle: 'इलेक्ट्रिक स्कूटर रेंज',
      catalogSub: 'रेंज, कैटेगरी और बजट के हिसाब से चुनें।',
      compareTitle: 'कीमत और फीचर्स की तुलना',
      compareSub: 'तीन Electrino EV मॉडल्स की कीमत, रेंज और EMI की सीधी तुलना करें।',
      quizTitle: 'आपका पर्सनल EV सुझाव',
      quizSub: 'सिर्फ 4 सवालों के जवाब दें और अपने रोज़ाना सफ़र के लिए सबसे अच्छा स्कूटर जानें।',
      stationsTitle: 'चार्जिंग स्टेशन व ऑफ़लाइन मैप',
      stationsSub: 'कोटद्वार और आसपास के चार्जिंग स्टेशनों का ऑफ़लाइन-सपोर्टेड मैप और रिव्यू।',
      appTitle: 'ऐप इंस्टॉल करें',
      appSub: 'तेज़ ऑफ़लाइन अनुभव के लिए Electrino EV ऐप को सीधे अपने फोन या डेस्कटॉप पर इंस्टॉल करें।',
      adminTitle: 'लॉगिन',
      adminSub: '',
    },
    actions: {
      all: 'सभी मॉडल',
      lowSpeed: 'Non-RTO मॉडल',
      highSpeed: 'RTO मॉडल',
      searchPlaceholder: 'मॉडल, बैटरी या रेंज खोजें...',
      compareAdd: 'तुलना करें',
      compareAdded: 'चयनित',
      viewDetails: 'डिटेल व EMI',
      bookTestRide: 'टेस्ट राइड बुक करें',
      downloadOfflineMap: 'मैप ऑफ़लाइन सेव करें',
      offlineReady: 'ऑफ़लाइन उपलब्ध',
      getDirections: 'रास्ता देखें',
      copyLink: 'लिंक कॉपी करें',
      copied: 'कॉपी हो गया',
      installApp: 'ऐप इंस्टॉल करें',
      signInGoogle: 'Google से लॉगिन करें',
      signOut: 'लॉग आउट',
      darkMode: 'डार्क',
      lightMode: 'लाइट',
      close: 'बंद करें',
      submit: 'जमा करें',
    },
    labels: {
      noLicense: 'बिना लाइसेंस / RTO',
      licenseReq: 'लाइसेंस ज़रूरी',
      inStock: 'उपलब्ध',
      outOfStock: 'वेटलिस्ट',
      emiFrom: 'EMI शुरू',
      perKm: '/किमी',
      range: 'रेंज',
      topSpeed: 'टॉप स्पीड',
      battery: 'बैटरी',
      chargingTime: 'चार्जिंग समय',
      reviews: 'रिव्यू',
      festivalCountdown: 'दिन शेष:',
      festivalToday: 'आज है',
    },
  },
  hn: {
    nav: {
      models: 'Models',
      compare: 'Compare',
      quiz: 'EV Quiz',
      charging: 'Charging',
      admin: 'Admin',
      bookRide: 'Book Ride',
    },
    hero: {
      exploreCatalog: 'Saare Models Dekhein',
      takeQuiz: 'Best EV Chunein',
      startingPrice: 'Starting Price',
      topRange: 'Max Range',
      runningCost: 'Kharch / km',
      warranty: 'Battery Warranty',
    },
    sections: {
      catalogTitle: 'Electrino Scooter Lineup',
      catalogSub: 'Range aur budget ke hisaab se filter karein.',
      compareTitle: 'Price aur Specs Compare Karein',
      compareSub: '3 Electrino EV scooters ki price, range, battery aur EMI saath mein compare karein.',
      quizTitle: 'Apna Perfect EV Dhundhein',
      quizSub: '4 quick sawaal ka jawaab dein aur apke route ke liye best scooter match paayein.',
      stationsTitle: 'Charging Stations & Offline Map',
      stationsSub: 'Kotdwara aur highway ke charging stations offline cache aur user reviews ke saath.',
      appTitle: 'App Install Karein',
      appSub: 'Fast offline access ke liye Electrino EV PWA app seedha apne phone ya desktop par install karein.',
      adminTitle: 'Login',
      adminSub: '',
    },
    actions: {
      all: 'Sabhi Models',
      lowSpeed: 'Non-RTO Models',
      highSpeed: 'RTO Models',
      searchPlaceholder: 'Model ya range search karein...',
      compareAdd: 'Compare',
      compareAdded: 'Added',
      viewDetails: 'Details & EMI',
      bookTestRide: 'Test Ride Book',
      downloadOfflineMap: 'Map Offline Save',
      offlineReady: 'Offline Ready',
      getDirections: 'Directions',
      copyLink: 'Link Copy Karein',
      copied: 'Copied',
      installApp: 'App Install',
      signInGoogle: 'Google Login',
      signOut: 'Logout',
      darkMode: 'Dark',
      lightMode: 'Light',
      close: 'Band Karein',
      submit: 'Submit',
    },
    labels: {
      noLicense: 'No License / RTO',
      licenseReq: 'License Zaroori',
      inStock: 'Stock Mein',
      outOfStock: 'Waitlist',
      emiFrom: 'EMI from',
      perKm: '/km',
      range: 'Range',
      topSpeed: 'Top Speed',
      battery: 'Battery',
      chargingTime: 'Charge Time',
      reviews: 'Reviews',
      festivalCountdown: 'din baaki:',
      festivalToday: 'Aaj hai',
    },
  },
  es: {
    nav: {
      models: 'Modelos',
      compare: 'Comparar',
      quiz: 'Test EV',
      charging: 'Carga',
      admin: 'Admin',
      bookRide: 'Probar',
    },
    hero: {
      exploreCatalog: 'Ver Catálogo',
      takeQuiz: 'Encontrar mi EV',
      startingPrice: 'Precio Inicial',
      topRange: 'Autonomía Máx.',
      runningCost: 'Costo por km',
      warranty: 'Garantía Batería',
    },
    sections: {
      catalogTitle: 'Scooters Eléctricos',
      catalogSub: 'Filtra por categoría, autonomía o presupuesto.',
      compareTitle: 'Comparación de Precios y Especificaciones',
      compareSub: 'Compara hasta tres modelos Electrino EV en precio, autonomía y cuota mensual.',
      quizTitle: 'Recomendación Personalizada de EV',
      quizSub: 'Responde cuatro preguntas sobre tu ruta diaria y descubre el modelo ideal.',
      stationsTitle: 'Estaciones de Carga y Mapa Sin Conexión',
      stationsSub: 'Mapa interactivo con caché sin conexión, conectores y reseñas de usuarios.',
      appTitle: 'Instalar la App',
      appSub: 'Instala la app Electrino EV directamente en tu teléfono o computadora para acceso sin conexión.',
      adminTitle: 'Iniciar Sesión',
      adminSub: '',
    },
    actions: {
      all: 'Todos',
      lowSpeed: 'Sin RTO',
      highSpeed: 'Modelos RTO',
      searchPlaceholder: 'Buscar modelo, batería...',
      compareAdd: 'Comparar',
      compareAdded: 'Agregado',
      viewDetails: 'Detalles y EMI',
      bookTestRide: 'Reservar Prueba',
      downloadOfflineMap: 'Guardar Offline',
      offlineReady: 'Disponible Offline',
      getDirections: 'Cómo llegar',
      copyLink: 'Copiar Enlace',
      copied: 'Copiado',
      installApp: 'Instalar App',
      signInGoogle: 'Acceder con Google',
      signOut: 'Salir',
      darkMode: 'Oscuro',
      lightMode: 'Claro',
      close: 'Cerrar',
      submit: 'Enviar',
    },
    labels: {
      noLicense: 'Sin Licencia',
      licenseReq: 'Requiere Licencia',
      inStock: 'En Stock',
      outOfStock: 'Lista de espera',
      emiFrom: 'Cuota desde',
      perKm: '/km',
      range: 'Autonomía',
      topSpeed: 'Vel. Máx.',
      battery: 'Batería',
      chargingTime: 'Carga',
      reviews: 'Reseñas',
      festivalCountdown: 'días para',
      festivalToday: 'Hoy es',
    },
  },
  fr: {
    nav: {
      models: 'Modèles',
      compare: 'Comparer',
      quiz: 'Quiz EV',
      charging: 'Recharge',
      admin: 'Admin',
      bookRide: 'Essayer',
    },
    hero: {
      exploreCatalog: 'Voir le Catalogue',
      takeQuiz: 'Trouver mon EV',
      startingPrice: 'Prix de Départ',
      topRange: 'Autonomie Max',
      runningCost: 'Coût au km',
      warranty: 'Garantie Batterie',
    },
    sections: {
      catalogTitle: 'Gamme Scooters Électriques',
      catalogSub: 'Filtrez par catégorie, autonomie ou budget.',
      compareTitle: 'Comparateur Prix & Caractéristiques',
      compareSub: 'Comparez jusqu’à trois modèles Electrino EV sur le prix, l’autonomie et le financement.',
      quizTitle: 'Recommandation EV Personnalisée',
      quizSub: 'Répondez à quatre questions rapides pour identifier le scooter adapté à vos trajets.',
      stationsTitle: 'Bornes de Recharge & Carte Hors Ligne',
      stationsSub: 'Carte interactive avec tuiles mises en cache hors ligne et avis utilisateurs.',
      appTitle: 'Installer l’Application',
      appSub: 'Installez l’application Electrino EV directement sur votre téléphone ou ordinateur pour un accès hors ligne.',
      adminTitle: 'Connexion',
      adminSub: '',
    },
    actions: {
      all: 'Tous',
      lowSpeed: 'Sans RTO',
      highSpeed: 'Modèles RTO',
      searchPlaceholder: 'Rechercher modèle, batterie...',
      compareAdd: 'Comparer',
      compareAdded: 'Ajouté',
      viewDetails: 'Détails & EMI',
      bookTestRide: 'Réserver un Essai',
      downloadOfflineMap: 'Mettre Hors Ligne',
      offlineReady: 'Hors Ligne Prêt',
      getDirections: 'Itinéraire',
      copyLink: 'Copier le Lien',
      copied: 'Copié',
      installApp: 'Installer',
      signInGoogle: 'Connexion Google',
      signOut: 'Déconnexion',
      darkMode: 'Sombre',
      lightMode: 'Clair',
      close: 'Fermer',
      submit: 'Envoyer',
    },
    labels: {
      noLicense: 'Sans Permis',
      licenseReq: 'Permis Requis',
      inStock: 'En Stock',
      outOfStock: 'Liste d’attente',
      emiFrom: 'À partir de',
      perKm: '/km',
      range: 'Autonomie',
      topSpeed: 'Vitesse Max',
      battery: 'Batterie',
      chargingTime: 'Recharge',
      reviews: 'Avis',
      festivalCountdown: 'jours avant',
      festivalToday: 'Aujourd’hui',
    },
  },
};

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function calcMonthlyEmi(price: number, downPct = 20, months = 24, annualRate = 11.5): number {
  const principal = Math.max(0, price * (1 - downPct / 100));
  const r = annualRate / 12 / 100;
  if (r === 0) return Math.round(principal / months);
  return Math.round((principal * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1));
}
