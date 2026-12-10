// «Гроші» живуть у базі Firebase «Розкладу»: той самий вхід Google, і оплати учнів (колекція payments) видно напряму.
// Ключі публічні за задумом Firebase; дані захищають правила в rozklad/firestore.rules (блок /fin).
window.FB_CONFIG = {
  apiKey: "AIzaSyC3sdw4lgVnVQ1srJjxQ__3TGTBnmLQOZQ",
  authDomain: "rozklad-zanyat-fe37b.firebaseapp.com",
  projectId: "rozklad-zanyat-fe37b",
  storageBucket: "rozklad-zanyat-fe37b.firebasestorage.app",
  messagingSenderId: "616512306581",
  appId: "1:616512306581:web:c3a30910770c693dc70a9c",
};
// Увійти може лише цей акаунт (той самий, що й викладач у «Розкладі»).
window.OWNER_EMAIL = "ikramoonfeyx@gmail.com";
