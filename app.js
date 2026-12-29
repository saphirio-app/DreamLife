// =================================
// DREAMLIFE - APPLICATION PRINCIPALE
// PROFIL + PUBLICATIONS + INTERACTIONS
// PARAMÈTRES + CERTIFICATION
// =================================

// =================================
// PROFIL UTILISATEUR
// =================================

const defaultProfile = {
  name: "Joël",
  username: "joel",
  bio: "Bienvenue sur mon profil DreamLife ✨",
  photo: "",
  followers: 0,
  following: 0
};

let profile = { ...defaultProfile };

try {
  const savedProfile = localStorage.getItem("dreamlife_profile");
  if (savedProfile) {
    profile = { ...defaultProfile, ...JSON.parse(savedProfile) };
  }
} catch (error) {
  console.warn("Impossible de charger le profil.");
}

function saveProfile() {
  try {
    localStorage.setItem("dreamlife_profile", JSON.stringify(profile));
  } catch (error) {
    alert("Le stockage est plein. Essaie une photo plus légère.");
  }
}

function getInitials(name) {
  return String(name || "JD")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join("") || "JD";
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}


// =================================
// STORIES
// =================================

const stories = [
  { name: "Votre story", initials: "JD", color: "#3478ff", own: true },
  { name: "Sarah", initials: "SA", color: "#8055ff" },
  { name: "Kevin", initials: "KE", color: "#e85d9e" },
  { name: "Mariam", initials: "MA", color: "#18a999" },
  { name: "David", initials: "DA", color: "#e69b35" }
];

function renderStories() {
  const storiesList = document.getElementById("storiesList");
  if (!storiesList) return;

  stories[0].initials = getInitials(profile.name);

  storiesList.innerHTML = stories.map(story => `
    <div class="story-item">
      <div class="story-avatar" style="background:${escapeHTML(story.color)}">
        ${escapeHTML(story.initials)}
        ${story.own ? '<span class="story-plus">+</span>' : ""}
      </div>
      <span>${escapeHTML(story.name)}</span>
    </div>
  `).join("");
}


// =================================
// PUBLICATIONS ET SAUVEGARDE
// =================================

const defaultPosts = [
  {
    id: 1,
    name: "Sarah Johnson",
    initials: "SA",
    time: "Il y a 15 min",
    text: "Profiter des petits moments de bonheur. ✨💙",
    image: null,
    likes: 24,
    liked: false,
    comments: 5,
    commentsList: [],
    isOwn: false
  },
  {
    id: 2,
    name: "Kevin Mensah",
    initials: "KE",
    time: "Il y a 1 h",
    text: "Bienvenue sur DreamLife ! Un nouvel espace pour partager, découvrir et s'inspirer. 🚀",
    image: null,
    likes: 42,
    liked: false,
    comments: 8,
    commentsList: [],
    isOwn: false
  }
];

function loadPosts() {
  try {
    const saved = localStorage.getItem("dreamlife_posts");

    if (!saved) return defaultPosts.map(post => ({ ...post }));

    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) return defaultPosts.map(post => ({ ...post }));

    return parsed.map(post => ({
      ...post,
      commentsList: Array.isArray(post.commentsList) ? post.commentsList : [],
      // Les anciennes URL blob ne fonctionnent pas après actualisation.
      image: typeof post.image === "string" && post.image.startsWith("blob:")
        ? null
        : post.image
    }));
  } catch (error) {
    console.warn("Impossible de charger les publications.");
    return defaultPosts.map(post => ({ ...post }));
  }
}

let posts = loadPosts();

function savePosts() {
  try {
    localStorage.setItem("dreamlife_posts", JSON.stringify(posts));
    return true;
  } catch (error) {
    alert("Le stockage de DreamLife est plein. Supprime certaines publications ou utilise une photo plus légère.");
    return false;
  }
}


// =================================
// ÉLÉMENTS PRINCIPAUX
// =================================

const postsList = document.getElementById("postsList");
const postInput = document.getElementById("postInput");
const createPostBtn = document.getElementById("createPostBtn");
const photoInput = document.getElementById("photoInput");
const photoPreview = document.getElementById("photoPreview");

const profileSection = document.getElementById("profileSection");
const feedSection = document.getElementById("feedSection");
const storiesSection = document.getElementById("storiesSection");
const composer = document.querySelector(".composer");

let selectedPhotoFile = null;
let selectedPhotoURL = null;


// =================================
// AFFICHER LES PUBLICATIONS
// =================================

function createPostHTML(post) {
  return `
    <article class="post-card">
      <div class="post-header">
        <div class="post-avatar">${escapeHTML(post.initials)}</div>
        <div class="post-user">
          <strong>${escapeHTML(post.name)}</strong>
          <span>${escapeHTML(post.time)}</span>
        </div>
        <button class="more-btn" aria-label="Plus">•••</button>
      </div>

      ${post.text ? `<p class="post-text">${escapeHTML(post.text)}</p>` : ""}

      ${post.image ? `
        <img src="${escapeHTML(post.image)}"
          alt="Photo publiée" class="post-image" loading="lazy">
      ` : ""}

      <div class="post-stats">
        <span>💜 ${Number(post.likes) || 0} J'aime</span>
        <span>${Number(post.comments) || 0} commentaires</span>
      </div>

      <div class="post-actions">
        <button class="${post.liked ? "liked" : ""}" data-like="${post.id}">
          ${post.liked ? "💜 J'aime" : "♡ J'aime"}
        </button>
        <button data-comment="${post.id}">▢ Commenter</button>
        <button data-share="${post.id}">↗ Partager</button>
      </div>
    </article>
  `;
}

function renderPosts() {
  if (postsList) {
    postsList.innerHTML = posts.map(createPostHTML).join("");
  }
  renderProfilePosts();
}

function renderProfilePosts() {
  const list = document.getElementById("profilePostsList");
  const count = document.getElementById("profilePostsCount");
  const ownPosts = posts.filter(post => post.isOwn === true);

  if (count) count.textContent = ownPosts.length;
  if (!list) return;

  if (ownPosts.length === 0) {
    list.innerHTML = `
      <p style="text-align:center;color:#a5a5b0;padding:25px;">
        Tu n'as pas encore publié. Tes publications apparaîtront ici.
      </p>
    `;
    return;
  }

  list.innerHTML = ownPosts.map(createPostHTML).join("");
}


// =================================
// AFFICHER LE PROFIL
// =================================

function renderProfile() {
  const name = document.getElementById("profileName");
  const username = document.getElementById("profileUsername");
  const bio = document.getElementById("profileBio");
  const initials = document.getElementById("profileInitials");
  const photo = document.getElementById("profilePhoto");

  if (name) name.textContent = profile.name;
  if (username) username.textContent = "@" + profile.username;
  if (bio) bio.textContent = profile.bio;

  if (initials) {
    initials.textContent = getInitials(profile.name);
    initials.hidden = Boolean(profile.photo);
  }

  if (photo) {
    if (profile.photo) {
      photo.src = profile.photo;
      photo.hidden = false;
    } else {
      photo.removeAttribute("src");
      photo.hidden = true;
    }
  }

  const followers = document.getElementById("profileFollowersCount");
  const following = document.getElementById("profileFollowingCount");

  if (followers) followers.textContent = profile.followers;
  if (following) following.textContent = profile.following;

  const badge = document.getElementById("profileVerifiedBadge");
  if (badge) badge.hidden = true;

  const composerAvatar = document.querySelector(".composer-avatar");
  if (composerAvatar) {
    composerAvatar.textContent = getInitials(profile.name);
    composerAvatar.style.backgroundImage = profile.photo
      ? `url("${profile.photo}")`
      : "";
    composerAvatar.style.backgroundSize = "cover";
    composerAvatar.style.backgroundPosition = "center";
  }

  renderProfilePosts();
}


// =================================
// MODIFIER LE PROFIL
// =================================

function editProfile() {
  const newName = prompt("Quel est ton nom ?", profile.name);
  if (newName === null) return;

  if (!newName.trim()) {
    alert("Le nom ne peut pas être vide.");
    return;
  }

  const newUsername = prompt(
    "Choisis ton nom d'utilisateur (sans @).",
    profile.username
  );
  if (newUsername === null) return;

  const cleanUsername = newUsername.trim()
    .replace(/^@+/, "")
    .replace(/\s+/g, "")
    .toLowerCase();

  if (!cleanUsername) {
    alert("Le nom d'utilisateur ne peut pas être vide.");
    return;
  }

  const newBio = prompt("Écris ta biographie :", profile.bio);
  if (newBio === null) return;

  profile.name = newName.trim();
  profile.username = cleanUsername;
  profile.bio = newBio.trim();

  saveProfile();
  renderProfile();
  renderStories();
  updateVerificationButton();

  alert("Ton profil a été mis à jour !");
}

document.getElementById("editProfileBtn")
  ?.addEventListener("click", editProfile);


// =================================
// PHOTO DE PROFIL
// =================================

const profilePhotoInput = document.createElement("input");
profilePhotoInput.type = "file";
profilePhotoInput.accept = "image/*";
profilePhotoInput.hidden = true;
document.body.appendChild(profilePhotoInput);

const profileAvatar = document.getElementById("profileAvatar");

if (profileAvatar) {
  profileAvatar.style.cursor = "pointer";
  profileAvatar.title = "Changer la photo de profil";
  profileAvatar.addEventListener("click", () => profilePhotoInput.click());
}

profilePhotoInput.addEventListener("change", () => {
  const file = profilePhotoInput.files[0];
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    alert("Choisis une image valide.");
    profilePhotoInput.value = "";
    return;
  }

  if (file.size > 2 * 1024 * 1024) {
    alert("Choisis une image de moins de 2 Mo.");
    profilePhotoInput.value = "";
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    profile.photo = reader.result;
    saveProfile();
    renderProfile();
    alert("Photo de profil mise à jour !");
  };

  reader.readAsDataURL(file);
});
// =================================
// APERÇU PHOTO DE PUBLICATION
// =================================

if (photoInput) {
  photoInput.addEventListener("change", () => {
    const file = photoInput.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Choisis une image valide.");
      photoInput.value = "";
      return;
    }

    if (file.size > 1.5 * 1024 * 1024) {
      alert("Pour conserver tes publications, choisis une photo de moins de 1,5 Mo.");
      photoInput.value = "";
      return;
    }

    selectedPhotoFile = file;

    if (selectedPhotoURL) URL.revokeObjectURL(selectedPhotoURL);
    selectedPhotoURL = URL.createObjectURL(file);

    if (photoPreview) {
      photoPreview.hidden = false;
      photoPreview.innerHTML = `
        <img src="${selectedPhotoURL}"
          alt="Aperçu de la photo"
          style="width:100%;max-height:250px;object-fit:cover;border-radius:14px;">
      `;
    }
  });
}


// =================================
// CRÉER UNE PUBLICATION
// =================================

function createPost() {
  if (!postInput) return;

  const text = postInput.value.trim();

  if (!text && !selectedPhotoFile) {
    alert("Ajoute un texte ou une photo avant de publier.");
    return;
  }

  const publish = imageData => {
    const newPost = {
      id: Date.now(),
      name: profile.name,
      initials: getInitials(profile.name),
      time: "À l'instant",
      text,
      image: imageData || null,
      likes: 0,
      liked: false,
      comments: 0,
      commentsList: [],
      isOwn: true
    };

    posts.unshift(newPost);

    if (!savePosts()) {
      posts.shift();
      return;
    }

    postInput.value = "";
    selectedPhotoFile = null;

    if (selectedPhotoURL) {
      URL.revokeObjectURL(selectedPhotoURL);
      selectedPhotoURL = null;
    }

    if (photoInput) photoInput.value = "";
    if (photoPreview) {
      photoPreview.innerHTML = "";
      photoPreview.hidden = false;
    }

    renderPosts();
    showPage("home");

    postsList?.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  };

  if (selectedPhotoFile) {
    const reader = new FileReader();

    reader.onload = () => publish(reader.result);
    reader.onerror = () => alert("Impossible de lire cette photo.");

    reader.readAsDataURL(selectedPhotoFile);
  } else {
    publish(null);
  }
}

createPostBtn?.addEventListener("click", createPost);

postInput?.addEventListener("keydown", event => {
  if (event.key === "Enter") {
    event.preventDefault();
    createPost();
  }
});


// =================================
// CERTIFICATION DREAMLIFE
// =================================

const requestVerificationBtn =
  document.getElementById("requestVerificationBtn");
const verificationModal =
  document.getElementById("verificationModal");
const closeVerificationBtn =
  document.getElementById("closeVerificationBtn");
const verificationForm =
  document.getElementById("verificationForm");

const verificationFullName =
  document.getElementById("verificationFullName");
const verificationUsername =
  document.getElementById("verificationUsername");
const verificationReason =
  document.getElementById("verificationReason");

function getVerificationRequests() {
  try {
    return JSON.parse(
      localStorage.getItem("dreamlife_verification_requests") || "[]"
    );
  } catch (error) {
    return [];
  }
}

function hasPendingVerificationRequest() {
  return getVerificationRequests().some(request =>
    request.username === profile.username &&
    request.status === "pending"
  );
}

function updateVerificationButton() {
  if (!requestVerificationBtn) return;

  const pending = hasPendingVerificationRequest();
  requestVerificationBtn.disabled = pending;
  requestVerificationBtn.textContent = pending
    ? "Demande en attente"
    : "Demander la certification";
}

function openVerificationModal() {
  if (!verificationModal) return;

  if (hasPendingVerificationRequest()) {
    alert("Ta demande de certification est déjà en attente.");
    updateVerificationButton();
    return;
  }

  if (verificationUsername) {
    verificationUsername.value = "@" + profile.username;
  }

  verificationModal.hidden = false;
  verificationModal.classList.add("active");
}

function closeVerificationModal() {
  if (!verificationModal) return;
  verificationModal.classList.remove("active");
  verificationModal.hidden = true;
}

closeVerificationBtn?.addEventListener("click", closeVerificationModal);

verificationModal?.addEventListener("click", event => {
  if (event.target === verificationModal) closeVerificationModal();
});


// =================================
// MENU À TROIS POINTS DU PROFIL
// =================================

const profileMoreMenu =
  document.querySelector(".profile-more-menu");
const shareProfileBtn =
  document.getElementById("shareProfileBtn");
const copyProfileLinkBtn =
  document.getElementById("copyProfileLinkBtn");
const profileSettingsBtn =
  document.getElementById("profileSettingsBtn");

function closeProfileMoreMenu() {
  if (profileMoreMenu) profileMoreMenu.open = false;
}

function getProfileLink() {
  return window.location.href;
}

async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }

    const temporaryInput = document.createElement("textarea");
    temporaryInput.value = text;
    temporaryInput.style.position = "fixed";
    temporaryInput.style.opacity = "0";
    document.body.appendChild(temporaryInput);
    temporaryInput.select();

    const copied = document.execCommand("copy");
    temporaryInput.remove();

    return copied;
  } catch (error) {
    return false;
  }
}

requestVerificationBtn?.addEventListener("click", () => {
  closeProfileMoreMenu();
  openVerificationModal();
});

shareProfileBtn?.addEventListener("click", async () => {
  closeProfileMoreMenu();

  const link = getProfileLink();

  if (navigator.share) {
    try {
      await navigator.share({
        title: "Profil DreamLife de " + profile.name,
        text: "Découvre mon profil sur DreamLife !",
        url: link
      });
    } catch (error) {
      if (error.name !== "AbortError") {
        alert("Le partage n'a pas pu être effectué.");
      }
    }
  } else {
    const copied = await copyToClipboard(link);
    alert(copied
      ? "Lien du profil copié ! Tu peux maintenant le partager."
      : "Impossible de partager le profil sur cet appareil.");
  }
});

copyProfileLinkBtn?.addEventListener("click", async () => {
  closeProfileMoreMenu();

  const copied = await copyToClipboard(getProfileLink());

  alert(copied
    ? "Le lien de ton profil a été copié !"
    : "Impossible de copier le lien. Réessaie.");
});


// =================================
// ENVOYER UNE DEMANDE DE CERTIFICATION
// =================================

verificationForm?.addEventListener("submit", event => {
  event.preventDefault();

  const fullName = verificationFullName?.value.trim() || "";
  const username = verificationUsername?.value
    .trim()
    .replace(/^@+/, "")
    .toLowerCase() || "";
  const reason = verificationReason?.value.trim() || "";

  if (!fullName || !username || !reason) {
    alert("Remplis tous les champs avant d'envoyer ta demande.");
    return;
  }

  if (hasPendingVerificationRequest()) {
    alert("Tu as déjà une demande de certification en attente.");
    updateVerificationButton();
    closeVerificationModal();
    return;
  }

  const requests = getVerificationRequests();

  requests.push({
    id: Date.now(),
    fullName,
    username,
    reason,
    status: "pending",
    submittedAt: new Date().toISOString()
  });

  try {
    localStorage.setItem(
      "dreamlife_verification_requests",
      JSON.stringify(requests)
    );
  } catch (error) {
    alert("Impossible d'enregistrer ta demande sur cet appareil.");
    return;
  }

  verificationForm.reset();
  closeVerificationModal();
  updateVerificationButton();

  alert(
    "Ta demande a été enregistrée sur cet appareil. " +
    "Elle n'a pas encore été transmise à l'équipe DreamLife."
  );
});


// =================================
// PARAMÈTRES DU PROFIL
// =================================

const settingsModal =
  document.getElementById("profileSettingsModal");
const closeSettingsBtn =
  document.getElementById("closeProfileSettingsBtn");
const visibilitySelect =
  document.getElementById("profileVisibility");
const notificationsToggle =
  document.getElementById("profileNotificationsToggle");
const saveSettingsBtn =
  document.getElementById("saveProfileSettingsBtn");
const settingsEditProfileBtn =
  document.getElementById("settingsEditProfileBtn");

const defaultSettings = {
  visibility: "public",
  notifications: true
};

let profileSettings = { ...defaultSettings };

function loadSettings() {
  try {
    const saved = localStorage.getItem("dreamlife_profile_settings");

    if (saved) {
      profileSettings = {
        ...defaultSettings,
        ...JSON.parse(saved)
      };
    }
  } catch (error) {
    console.warn("Impossible de charger les paramètres.");
  }
}

function showSettingsValues() {
  if (visibilitySelect) {
    visibilitySelect.value = profileSettings.visibility;
  }

  if (notificationsToggle) {
    notificationsToggle.checked = profileSettings.notifications;
  }
}

function openSettings() {
  if (!settingsModal) {
    alert("La fenêtre des paramètres est introuvable dans index.html.");
    return;
  }

  showSettingsValues();
  settingsModal.hidden = false;
  settingsModal.classList.add("active");
}

function closeSettings() {
  if (!settingsModal) return;
  settingsModal.classList.remove("active");
  settingsModal.hidden = true;
}

profileSettingsBtn?.addEventListener("click", () => {
  closeProfileMoreMenu();
  openSettings();
});

closeSettingsBtn?.addEventListener("click", closeSettings);

settingsModal?.addEventListener("click", event => {
  if (event.target === settingsModal) closeSettings();
});

settingsEditProfileBtn?.addEventListener("click", () => {
  closeSettings();
  editProfile();
});

saveSettingsBtn?.addEventListener("click", () => {
  profileSettings.visibility =
    visibilitySelect?.value === "private" ? "private" : "public";

  profileSettings.notifications =
    notificationsToggle ? notificationsToggle.checked : true;

  try {
    localStorage.setItem(
      "dreamlife_profile_settings",
      JSON.stringify(profileSettings)
    );

    closeSettings();
    alert("Tes paramètres ont été enregistrés !");
  } catch (error) {
    alert("Impossible d'enregistrer tes paramètres.");
  }
});
// =================================
// COMMENTAIRES
// =================================

let activePostId = null;

const commentsModal = document.getElementById("commentsModal");
const commentsList = document.getElementById("commentsList");
const commentInput = document.getElementById("commentInput");
const sendCommentBtn = document.getElementById("sendCommentBtn");
const closeCommentsBtn = document.getElementById("closeCommentsBtn");

function renderComments() {
  if (!commentsList || activePostId === null) return;

  const post = posts.find(item => item.id === activePostId);
  if (!post) return;

  post.commentsList = Array.isArray(post.commentsList)
    ? post.commentsList
    : [];

  if (post.commentsList.length === 0) {
    commentsList.innerHTML = `
      <p style="text-align:center;color:#a5a5b0;padding:25px;">
        Aucun commentaire pour le moment.
        Sois le premier à commenter !
      </p>
    `;
    return;
  }

  commentsList.innerHTML = post.commentsList.map(comment => `
    <div class="comment-item">
      <strong>${escapeHTML(comment.name)}</strong>
      <p>${escapeHTML(comment.text)}</p>
    </div>
  `).join("");
}

function openComments(postId) {
  activePostId = postId;

  if (commentsModal) {
    commentsModal.classList.add("active");
  }

  renderComments();
  commentInput?.focus();
}

function closeComments() {
  commentsModal?.classList.remove("active");
  activePostId = null;

  if (commentInput) commentInput.value = "";
}

function sendComment() {
  if (!commentInput || activePostId === null) return;

  const text = commentInput.value.trim();

  if (!text) {
    alert("Écris un commentaire avant de publier.");
    return;
  }

  const post = posts.find(item => item.id === activePostId);
  if (!post) return;

  if (!Array.isArray(post.commentsList)) {
    post.commentsList = [];
  }

  post.commentsList.push({
    name: profile.name,
    text
  });

  post.comments = post.commentsList.length;

  if (!savePosts()) {
    post.commentsList.pop();
    post.comments = post.commentsList.length;
    return;
  }

  commentInput.value = "";
  renderComments();
  renderPosts();
}

sendCommentBtn?.addEventListener("click", sendComment);

commentInput?.addEventListener("keydown", event => {
  if (event.key === "Enter") {
    event.preventDefault();
    sendComment();
  }
});

closeCommentsBtn?.addEventListener("click", closeComments);

commentsModal?.addEventListener("click", event => {
  if (event.target === commentsModal) closeComments();
});


// =================================
// LIKES, COMMENTAIRES ET PARTAGES
// =================================

function handlePostActions(event) {
  const target = event.target;
  if (!(target instanceof Element)) return;

  const likeButton = target.closest("[data-like]");
  const commentButton = target.closest("[data-comment]");
  const shareButton = target.closest("[data-share]");

  if (likeButton) {
    const post = posts.find(
      item => item.id === Number(likeButton.dataset.like)
    );

    if (post) {
      const previousLiked = post.liked;
      const previousLikes = post.likes;

      post.liked = !post.liked;
      post.likes = Math.max(
        0,
        (Number(post.likes) || 0) + (post.liked ? 1 : -1)
      );

      if (!savePosts()) {
        post.liked = previousLiked;
        post.likes = previousLikes;
      }

      renderPosts();
    }
  }

  if (commentButton) {
    openComments(Number(commentButton.dataset.comment));
  }

  if (shareButton) {
    const post = posts.find(
      item => item.id === Number(shareButton.dataset.share)
    );

    if (!post) return;

    const shareText = post.text ||
      "Découvrez cette publication sur DreamLife.";

    if (navigator.share) {
      navigator.share({
        title: "DreamLife",
        text: shareText,
        url: getProfileLink()
      }).catch(() => {});
    } else {
      copyToClipboard(shareText).then(copied => {
        alert(copied
          ? "Publication copiée !"
          : "Impossible de copier cette publication.");
      });
    }
  }
}

postsList?.addEventListener("click", handlePostActions);

document.getElementById("profilePostsList")
  ?.addEventListener("click", handlePostActions);


// =================================
// NAVIGATION ENTRE LES PAGES
// =================================

function showPage(page) {
  const showProfile = page === "profile";

  if (profileSection) profileSection.hidden = !showProfile;
  if (feedSection) feedSection.hidden = showProfile;
  if (storiesSection) storiesSection.hidden = showProfile;
  if (composer) composer.hidden = showProfile;
  if (photoPreview) photoPreview.hidden = showProfile;

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === page
    );
  });

  if (showProfile) renderProfile();

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", () => {
    const page = button.dataset.page;

    if (page === "home" || page === "profile") {
      showPage(page);
    } else if (page === "friends") {
      alert("L'espace Amis sera développé prochainement.");
    } else if (page === "notifications") {
      alert("Les notifications seront développées prochainement.");
    }
  });
});


// =================================
// BOUTON DE CRÉATION
// =================================

document.getElementById("createBtn")?.addEventListener("click", () => {
  showPage("home");
  postInput?.focus();

  composer?.scrollIntoView({
    behavior: "smooth"
  });
});


// =================================
// RECHERCHE
// =================================

document.getElementById("searchBtn")?.addEventListener("click", () => {
  alert("La recherche DreamLife sera développée prochainement.");
});


// =================================
// NOTIFICATIONS
// =================================

document.getElementById("notificationBtn")?.addEventListener("click", () => {
  if (profileSettings.notifications) {
    alert("Vous n'avez pas encore de notifications.");
  } else {
    alert("Les notifications sont désactivées dans tes paramètres.");
  }
});


// =================================
// INITIALISATION
// =================================

loadSettings();
renderStories();
renderPosts();
renderProfile();
showSettingsValues();
updateVerificationButton();
showPage("home");

 
// =============================================
// DREAMLIFE - AUTHENTIFICATION SUPABASE
// GOOGLE + EMAIL + MOT DE PASSE
// =============================================

const SUPABASE_URL = "https://ewwrdwafbtmzumiymnha.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_vroPworLeiySLFbze8R2Gg_lYTitgsA";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

// Éléments de connexion
const authSection = document.getElementById("authSection");
const googleLoginBtn = document.getElementById("googleLoginBtn");
const emailLoginForm = document.getElementById("emailLoginForm");
const authEmail = document.getElementById("authEmail");
const authPassword = document.getElementById("authPassword");
const authMessage = document.getElementById("authMessage");
const showSignupBtn = document.getElementById("showSignupBtn");
const emailLoginBtn = document.getElementById("emailLoginBtn");

let signupMode = false;

// =============================================
// STYLE DE LA PAGE DE CONNEXION
// =============================================

const authStyle = document.createElement("style");

authStyle.textContent = `
.auth-section {
  position: fixed;
  inset: 0;
  z-index: 99999;
  overflow-y: auto;
  background: #080b19;
  color: white;
  padding: 35px 18px;
  box-sizing: border-box;
}

.auth-section[hidden] {
  display: none !important;
}

.auth-container {
  width: 100%;
  max-width: 430px;
  margin: 30px auto;
}

.auth-brand {
  text-align: center;
  margin-bottom: 30px;
}

.auth-brand .brand-icon {
  font-size: 45px;
  color: #568cff;
}

.auth-brand h1 {
  font-size: 30px;
  margin: 8px 0;
}

.auth-brand p,
.auth-description,
.auth-footer {
  color: #a8afc5;
}

.auth-card {
  background: #11182b;
  border: 1px solid #26314b;
  border-radius: 20px;
  padding: 25px 20px;
}

.auth-card h2 {
  font-size: 23px;
  margin-top: 0;
}

.auth-card label {
  display: block;
  margin: 18px 0 8px;
  color: #dce3f5;
}

.auth-card input {
  width: 100%;
  box-sizing: border-box;
  padding: 14px;
  border-radius: 10px;
  border: 1px solid #34415f;
  background: #0b1020;
  color: white;
  outline: none;
}

.auth-card input:focus {
  border-color: #568cff;
}

.google-login-btn,
#emailLoginBtn {
  width: 100%;
  min-height: 49px;
  border: none;
  border-radius: 11px;
  font-weight: 700;
  cursor: pointer;
  margin-top: 18px;
}

.google-login-btn {
  background: white;
  color: #222;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
}

#emailLoginBtn {
  background: linear-gradient(110deg,#287cff,#7555ff);
  color: white;
}

.auth-divider {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #929bb3;
  font-size: 12px;
  margin: 24px 0;
}

.auth-divider::before,
.auth-divider::after {
  content: "";
  flex: 1;
  height: 1px;
  background: #303b55;
}

.auth-switch-btn {
  display: block;
  width: 100%;
  border: none;
  background: transparent;
  color: #7fa9ff;
  padding: 18px 5px 5px;
  font-weight: 700;
  cursor: pointer;
}

.auth-message {
  color: #a9c6ff;
  text-align: center;
  font-size: 13px;
  line-height: 1.5;
}

.auth-footer {
  text-align: center;
  font-size: 12px;
  margin-top: 22px;
}

.auth-logout-btn {
  border: 1px solid #34415f;
  color: white;
  background: #18223a;
  border-radius: 9px;
  padding: 8px 12px;
  cursor: pointer;
}
`;

document.head.appendChild(authStyle);

// =============================================
// AFFICHER OU MASQUER L'APPLICATION
// =============================================

function showAuthenticatedApp(isConnected) {
  const header = document.querySelector(".topbar");
  const main = document.getElementById("mainContent");
  const navigation = document.querySelector(".bottom-nav");

  if (authSection) {
    authSection.hidden = isConnected;
  }

  if (header) header.hidden = !isConnected;
  if (main) main.hidden = !isConnected;
  if (navigation) navigation.hidden = !isConnected;
}

// =============================================
// MESSAGES
// =============================================

function showAuthMessage(message) {
  if (authMessage) {
    authMessage.textContent = message;
  }
}

// =============================================
// CONNEXION AVEC GOOGLE
// =============================================

googleLoginBtn?.addEventListener("click", async () => {
  showAuthMessage("Ouverture de Google...");

  googleLoginBtn.disabled = true;

  try {
    const { error } = await supabaseClient.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: "https://saphirio-app.github.io/DreamLife/"
      }
    });

    if (error) throw error;

  } catch (error) {
    showAuthMessage(
      "Connexion Google impossible : " + error.message
    );
    googleLoginBtn.disabled = false;
  }
});

// =============================================
// CONNEXION ET INSCRIPTION PAR EMAIL
// =============================================

showSignupBtn?.addEventListener("click", () => {
  signupMode = !signupMode;

  if (signupMode) {
    emailLoginBtn.textContent = "Créer mon compte";
    showSignupBtn.textContent = "J'ai déjà un compte : me connecter";
    showAuthMessage("Renseigne ton adresse e-mail et crée un mot de passe.");
  } else {
    emailLoginBtn.textContent = "Se connecter";
    showSignupBtn.textContent = "Créer un compte DreamLife";
    showAuthMessage("");
  }
});

emailLoginForm?.addEventListener("submit", async event => {
  event.preventDefault();

  const email = authEmail.value.trim();
  const password = authPassword.value;

  if (!email || !password) {
    showAuthMessage("Remplis tous les champs.");
    return;
  }

  emailLoginBtn.disabled = true;
  showAuthMessage("Connexion en cours...");

  try {
    if (signupMode) {
      const { data, error } =
        await supabaseClient.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo:
              "https://saphirio-app.github.io/DreamLife/"
          }
        });

      if (error) throw error;

      if (data.session) {
        showAuthMessage("Compte créé avec succès !");
      } else {
        showAuthMessage(
          "Compte créé ! Consulte ta boîte e-mail pour confirmer ton adresse avant de te connecter."
        );
      }

    } else {
      const { error } =
        await supabaseClient.auth.signInWithPassword({
          email,
          password
        });

      if (error) throw error;
    }

  } catch (error) {
    showAuthMessage(error.message);
  } finally {
    emailLoginBtn.disabled = false;
  }
});

// =============================================
// BOUTON DE DÉCONNEXION
// =============================================

const logoutBtn = document.createElement("button");

logoutBtn.type = "button";
logoutBtn.textContent = "Déconnexion";
logoutBtn.className = "auth-logout-btn";
logoutBtn.style.marginLeft = "8px";

document.querySelector(".top-actions")?.appendChild(logoutBtn);

logoutBtn.addEventListener("click", async () => {
  const confirmed = confirm("Veux-tu vraiment te déconnecter de DreamLife ?");

  if (!confirmed) return;

  const { error } = await supabaseClient.auth.signOut();

  if (error) {
    alert("Impossible de se déconnecter : " + error.message);
  }
});

// =============================================
// SESSION ET UTILISATEUR CONNECTÉ
// =============================================

async function initializeDreamLifeAuth() {
  showAuthenticatedApp(false);

  const {
    data: { session },
    error
  } = await supabaseClient.auth.getSession();

  if (error) {
    showAuthMessage("Impossible de vérifier la session.");
    return;
  }

  showAuthenticatedApp(Boolean(session));

  if (session?.user) {
    console.log("DreamLife : utilisateur connecté.");
  }

  supabaseClient.auth.onAuthStateChange(
    (event, session) => {
      showAuthenticatedApp(Boolean(session));

      if (session?.user) {
        console.log("Session DreamLife active.");
      } else {
        console.log("Aucun utilisateur connecté.");
      }
    }
  );
}

initializeDreamLifeAuth();

// =============================================
// DREAMLIFE - SYNCHRONISATION DES PROFILS
// SUPABASE DATABASE
// =============================================

async function syncDreamLifeProfile(user) {
  if (!user) return;

  try {
    const { data: existingProfile, error: readError } =
      await supabaseClient
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();

    if (readError) throw readError;

    if (existingProfile) {
      profile.name = existingProfile.full_name || profile.name;
      profile.username = existingProfile.username || profile.username;
      profile.bio = existingProfile.bio || "";

      originalSaveProfile();
      renderProfile();
      renderStories();

      console.log("Profil DreamLife chargé depuis Supabase.");
      return;
    }

    const newProfile = {
      id: user.id,
      username: profile.username,
      full_name: profile.name,
      bio: profile.bio,
      avatar_url: null,
      updated_at: new Date().toISOString()
    };

    const { error: insertError } = await supabaseClient
      .from("profiles")
      .insert(newProfile);

    if (insertError) throw insertError;

    console.log("Nouveau profil DreamLife créé dans Supabase.");

  } catch (error) {
    console.error("Erreur de synchronisation du profil :", error);
    alert(
      "Le profil n'a pas pu être synchronisé : " + error.message
    );
  }
}

// Conserver la sauvegarde locale existante
const originalSaveProfile = saveProfile;

// Sauvegarder localement et dans Supabase
saveProfile = function () {
  originalSaveProfile();

  supabaseClient.auth.getUser().then(({ data, error }) => {
    if (error) {
      console.error(error);
      return;
    }

    if (data.user) {
      updateDreamLifeProfile(data.user);
    }
  });
};

// Mettre à jour le profil distant
async function updateDreamLifeProfile(user) {
  if (!user) return;

  const { error } = await supabaseClient
    .from("profiles")
    .update({
      username: profile.username,
      full_name: profile.name,
      bio: profile.bio,
      updated_at: new Date().toISOString()
    })
    .eq("id", user.id);

  if (error) {
    console.error("Erreur de mise à jour du profil :", error);
  } else {
    console.log("Profil DreamLife synchronisé.");
  }
}

// Charger le profil à chaque connexion
supabaseClient.auth.onAuthStateChange((event, session) => {
  if (session?.user) {
    setTimeout(() => {
      syncDreamLifeProfile(session.user);
    }, 0);
  }
});


