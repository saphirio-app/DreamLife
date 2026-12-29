// =================================
// DREAMLIFE - APPLICATION PRINCIPALE
// PROFIL + PUBLICATIONS + INTERACTIONS
// + DEMANDES DE CERTIFICATION
// + MENU DU PROFIL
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
    alert("Le stockage est plein. Essaie une image de profil plus légère.");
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


// =================================
// PUBLICATIONS
// =================================

let posts = [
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
    isOwn: false
  }
];


// =================================
// ÉLÉMENTS HTML
// =================================

const storiesList = document.getElementById("storiesList");
const postsList = document.getElementById("postsList");
const postInput = document.getElementById("postInput");
const createPostBtn = document.getElementById("createPostBtn");
const photoInput = document.getElementById("photoInput");
const photoPreview = document.getElementById("photoPreview");

const profileSection = document.getElementById("profileSection");
const feedSection = document.getElementById("feedSection");
const storiesSection = document.getElementById("storiesSection");
const composer = document.querySelector(".composer");

let selectedPhotoURL = null;


// =================================
// SÉCURITÉ DU TEXTE
// =================================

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
// AFFICHER LES STORIES
// =================================

function renderStories() {
  if (!storiesList) return;

  stories[0].name = "Votre story";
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
// AFFICHER UNE PUBLICATION
// =================================

function createPostHTML(post) {
  return `
    <article class="post-card">

      <div class="post-header">
        <div class="post-avatar">
          ${escapeHTML(post.initials)}
        </div>

        <div class="post-user">
          <strong>${escapeHTML(post.name)}</strong>
          <span>${escapeHTML(post.time)}</span>
        </div>

        <button class="more-btn" aria-label="Plus">•••</button>
      </div>

      ${post.text ? `
        <p class="post-text">${escapeHTML(post.text)}</p>
      ` : ""}

      ${post.image ? `
        <img
          src="${escapeHTML(post.image)}"
          alt="Photo publiée"
          class="post-image"
          loading="lazy"
        >
      ` : ""}

      <div class="post-stats">
        <span>💜 ${post.likes} J'aime</span>
        <span>${post.comments} commentaires</span>
      </div>

      <div class="post-actions">

        <button
          class="${post.liked ? "liked" : ""}"
          data-like="${post.id}"
        >
          ${post.liked ? "💜 J'aime" : "♡ J'aime"}
        </button>

        <button data-comment="${post.id}">
          ▢ Commenter
        </button>

        <button data-share="${post.id}">
          ↗ Partager
        </button>

      </div>
    </article>
  `;
}


// =================================
// AFFICHER LES PUBLICATIONS
// =================================

function renderPosts() {
  if (postsList) {
    postsList.innerHTML = posts.map(createPostHTML).join("");
  }

  renderProfilePosts();
}


// =================================
// PUBLICATIONS DU PROFIL
// =================================

function renderProfilePosts() {
  const profilePostsList = document.getElementById("profilePostsList");
  const profilePostsCount = document.getElementById("profilePostsCount");

  const ownPosts = posts.filter(post => post.isOwn === true);

  if (profilePostsCount) {
    profilePostsCount.textContent = ownPosts.length;
  }

  if (!profilePostsList) return;

  if (ownPosts.length === 0) {
    profilePostsList.innerHTML = `
      <p style="text-align:center;color:#a5a5b0;padding:25px;">
        Tu n'as pas encore publié.
        Tes publications apparaîtront ici.
      </p>
    `;
    return;
  }

  profilePostsList.innerHTML = ownPosts.map(createPostHTML).join("");
}


// =================================
// INFORMATIONS DU PROFIL
// =================================

function renderProfile() {
  const profileName = document.getElementById("profileName");
  const profileUsername = document.getElementById("profileUsername");
  const profileBio = document.getElementById("profileBio");
  const profileInitials = document.getElementById("profileInitials");
  const profilePhoto = document.getElementById("profilePhoto");

  if (profileName) {
    profileName.textContent = profile.name;
  }

  if (profileUsername) {
    profileUsername.textContent = "@" + profile.username;
  }

  if (profileBio) {
    profileBio.textContent = profile.bio;
  }

  if (profileInitials) {
    profileInitials.textContent = getInitials(profile.name);
    profileInitials.hidden = Boolean(profile.photo);
  }

  if (profilePhoto) {
    if (profile.photo) {
      profilePhoto.src = profile.photo;
      profilePhoto.hidden = false;
    } else {
      profilePhoto.removeAttribute("src");
      profilePhoto.hidden = true;
    }
  }

  const followers = document.getElementById("profileFollowersCount");
  const following = document.getElementById("profileFollowingCount");

  if (followers) followers.textContent = profile.followers;
  if (following) following.textContent = profile.following;

  // Le badge reste caché tant qu'une validation officielle
  // par le système sécurisé DreamLife n'a pas été effectuée.
  const verifiedBadge = document.getElementById("profileVerifiedBadge");

  if (verifiedBadge) {
    verifiedBadge.hidden = true;
  }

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

const editProfileBtn = document.getElementById("editProfileBtn");

if (editProfileBtn) {
  editProfileBtn.addEventListener("click", () => {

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

    const cleanUsername = newUsername
      .trim()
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

    alert("Ton profil a été mis à jour !");
  });
}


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

  profileAvatar.addEventListener("click", () => {
    profilePhotoInput.click();
  });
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

    if (selectedPhotoURL) {
      URL.revokeObjectURL(selectedPhotoURL);
    }

    selectedPhotoURL = URL.createObjectURL(file);

    if (photoPreview) {
      photoPreview.innerHTML = `
        <img
          src="${selectedPhotoURL}"
          alt="Aperçu de la photo"
          style="
            width:100%;
            max-height:250px;
            object-fit:cover;
            border-radius:14px;
          "
        >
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

  if (!text && !selectedPhotoURL) {
    alert("Ajoute un texte ou une photo avant de publier.");
    return;
  }

  const newPost = {
    id: Date.now(),
    name: profile.name,
    initials: getInitials(profile.name),
    time: "À l'instant",
    text: text,
    image: selectedPhotoURL,
    likes: 0,
    liked: false,
    comments: 0,
    commentsList: [],
    isOwn: true
  };

  posts.unshift(newPost);

  postInput.value = "";
  selectedPhotoURL = null;

  if (photoInput) photoInput.value = "";
  if (photoPreview) photoPreview.innerHTML = "";

  renderPosts();
  showPage("home");

  if (postsList) {
    postsList.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }
}

if (createPostBtn) {
  createPostBtn.addEventListener("click", createPost);
}

if (postInput) {
  postInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      createPost();
    }
  });
}


// =================================
// CERTIFICATION DREAMLIFE
// =================================

const requestVerificationBtn = document.getElementById("requestVerificationBtn");
const verificationModal = document.getElementById("verificationModal");
const closeVerificationBtn = document.getElementById("closeVerificationBtn");
const verificationForm = document.getElementById("verificationForm");

const verificationFullName = document.getElementById("verificationFullName");
const verificationUsername = document.getElementById("verificationUsername");
const verificationReason = document.getElementById("verificationReason");


// Récupérer les demandes enregistrées sur cet appareil.

function getVerificationRequests() {
  try {
    const savedRequests = localStorage.getItem("dreamlife_verification_requests");

    return savedRequests ? JSON.parse(savedRequests) : [];
  } catch (error) {
    console.warn("Impossible de charger les demandes de certification.");
    return [];
  }
}


// Vérifier si une demande est déjà en attente.

function hasPendingVerificationRequest() {
  const requests = getVerificationRequests();

  return requests.some(request =>
    request.username === profile.username &&
    request.status === "pending"
  );
}


// Actualiser le bouton de certification.

function updateVerificationButton() {
  if (!requestVerificationBtn) return;

  const pending = hasPendingVerificationRequest();

  requestVerificationBtn.disabled = pending;

  if (pending) {
    requestVerificationBtn.textContent = "Demande en attente";
  } else {
    requestVerificationBtn.textContent = "Demander la certification";
  }
}


// Ouvrir la fenêtre.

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


// Fermer la fenêtre.

function closeVerificationModal() {
  if (!verificationModal) return;

  verificationModal.classList.remove("active");
  verificationModal.hidden = true;
}


// Bouton de fermeture.

if (closeVerificationBtn) {
  closeVerificationBtn.addEventListener("click", closeVerificationModal);
}


// Fermer en cliquant à l'extérieur de la fenêtre.

if (verificationModal) {
  verificationModal.addEventListener("click", event => {
    if (event.target === verificationModal) {
      closeVerificationModal();
    }
  });
}


// =================================
// MENU À TROIS POINTS DU PROFIL
// =================================

const profileMoreMenu = document.querySelector(".profile-more-menu");
const shareProfileBtn = document.getElementById("shareProfileBtn");
const copyProfileLinkBtn = document.getElementById("copyProfileLinkBtn");
const profileSettingsBtn = document.getElementById("profileSettingsBtn");


// Fermer le menu après avoir choisi une option.

function closeProfileMoreMenu() {
  if (profileMoreMenu) {
    profileMoreMenu.open = false;
  }
}


// Obtenir le lien du profil actuel.

function getProfileLink() {
  return window.location.href;
}


// Copier un texte dans le presse-papiers.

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


// Demander la certification depuis le menu.

if (requestVerificationBtn) {
  requestVerificationBtn.addEventListener("click", () => {
    closeProfileMoreMenu();
    openVerificationModal();
  });
}


// Partager le profil.

if (shareProfileBtn) {
  shareProfileBtn.addEventListener("click", async () => {
    closeProfileMoreMenu();

    const profileLink = getProfileLink();

    const shareData = {
      title: "Profil DreamLife de " + profile.name,
      text: "Découvre mon profil sur DreamLife !",
      url: profileLink
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
      } catch (error) {
        if (error.name !== "AbortError") {
          alert("Le partage n'a pas pu être effectué.");
        }
      }
    } else {
      const copied = await copyToClipboard(profileLink);

      if (copied) {
        alert("Lien du profil copié ! Tu peux maintenant le partager.");
      } else {
        alert("Impossible de partager le profil sur cet appareil.");
      }
    }
  });
}


// Copier le lien du profil.

if (copyProfileLinkBtn) {
  copyProfileLinkBtn.addEventListener("click", async () => {
    closeProfileMoreMenu();

    const copied = await copyToClipboard(getProfileLink());

    if (copied) {
      alert("Le lien de ton profil a été copié !");
    } else {
      alert("Impossible de copier le lien. Réessaie.");
    }
  });
}


// Paramètres du profil.

if (profileSettingsBtn) {
  profileSettingsBtn.addEventListener("click", () => {
    closeProfileMoreMenu();

    alert("Les paramètres du profil DreamLife seront bientôt disponibles.");
  });
}


// Envoyer la demande de certification.

if (verificationForm) {
  verificationForm.addEventListener("submit", event => {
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

    const newRequest = {
      id: Date.now(),
      fullName: fullName,
      username: username,
      reason: reason,
      status: "pending",
      submittedAt: new Date().toISOString()
    };

    requests.push(newRequest);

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
}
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

  if (!post.commentsList) {
    post.commentsList = [];
  }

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

  if (commentInput) commentInput.focus();
}

function closeComments() {
  if (commentsModal) {
    commentsModal.classList.remove("active");
  }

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

  if (!post.commentsList) {
    post.commentsList = [];
  }

  post.commentsList.push({
    name: profile.name,
    text: text
  });

  post.comments = post.commentsList.length;
  commentInput.value = "";

  renderComments();
  renderPosts();
}

if (sendCommentBtn) {
  sendCommentBtn.addEventListener("click", sendComment);
}

if (commentInput) {
  commentInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      sendComment();
    }
  });
}

if (closeCommentsBtn) {
  closeCommentsBtn.addEventListener("click", closeComments);
}

if (commentsModal) {
  commentsModal.addEventListener("click", event => {
    if (event.target === commentsModal) {
      closeComments();
    }
  });
}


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
      post.liked = !post.liked;
      post.likes += post.liked ? 1 : -1;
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
        text: shareText
      }).catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(shareText)
        .then(() => alert("Publication copiée !"))
        .catch(() => alert("Impossible de copier cette publication."));
    } else {
      alert("Le partage n'est pas disponible sur cet appareil.");
    }
  }
}

if (postsList) {
  postsList.addEventListener("click", handlePostActions);
}

const profilePostsList = document.getElementById("profilePostsList");

if (profilePostsList) {
  profilePostsList.addEventListener("click", handlePostActions);
}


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

  if (showProfile) {
    renderProfile();
    window.scrollTo({ top: 0, behavior: "smooth" });
  } else {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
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
  alert("Vous n'avez pas encore de notifications.");
});


// =================================
// INITIALISATION
// =================================

renderStories();
renderPosts();
renderProfile();
updateVerificationButton();
showPage("home");