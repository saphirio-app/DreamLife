
// =================================
// DREAMLIFE - APPLICATION PRINCIPALE
// VERSION CORRIGÉE ET AMÉLIORÉE
// =================================

// STORIES
const stories = [
  { name: "Votre story", initials: "JD", color: "#3478ff", own: true },
  { name: "Sarah", initials: "SA", color: "#8055ff" },
  { name: "Kevin", initials: "KE", color: "#e85d9e" },
  { name: "Mariam", initials: "MA", color: "#18a999" },
  { name: "David", initials: "DA", color: "#e69b35" }
];

// PUBLICATIONS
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
    comments: 5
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
    comments: 8
  }
];

// ÉLÉMENTS HTML
const storiesList = document.getElementById("storiesList");
const postsList = document.getElementById("postsList");
const postInput = document.getElementById("postInput");
const createPostBtn = document.getElementById("createPostBtn");
const photoInput = document.getElementById("photoInput");
const photoPreview = document.getElementById("photoPreview");

// Photo sélectionnée temporairement
let selectedPhotoURL = null;

// SÉCURITÉ DU TEXTE
function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

// AFFICHER LES STORIES
function renderStories() {
  if (!storiesList) return;

  storiesList.innerHTML = stories.map(story => `
    <div class="story-item">
      <div class="story-avatar" style="background:${escapeHTML(story.color)}">
        ${escapeHTML(story.initials)}
        ${story.own ? '<span class="story-plus">+</span>' : ''}
      </div>
      <span>${escapeHTML(story.name)}</span>
    </div>
  `).join("");
}

// AFFICHER LES PUBLICATIONS
function renderPosts() {
  if (!postsList) return;

  postsList.innerHTML = posts.map(post => `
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
  `).join("");
}

// APERÇU DE LA PHOTO
if (photoInput) {
  photoInput.addEventListener("change", () => {
    const file = photoInput.files[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Choisis une image valide.");
      photoInput.value = "";
      return;
    }

    // Libérer l'ancien aperçu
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

// CRÉER UNE PUBLICATION
function createPost() {
  if (!postInput) return;

  const text = postInput.value.trim();

  if (!text && !selectedPhotoURL) {
    alert("Ajoute un texte ou une photo avant de publier.");
    return;
  }

  const newPost = {
    id: Date.now(),
    name: "Vous",
    initials: "JD",
    time: "À l'instant",
    text: text,
    image: selectedPhotoURL,
    likes: 0,
    liked: false,
    comments: 0
  };

  posts.unshift(newPost);

  // Réinitialiser le formulaire
  postInput.value = "";
  selectedPhotoURL = null;

  if (photoInput) {
    photoInput.value = "";
  }

  if (photoPreview) {
    photoPreview.innerHTML = "";
  }

  renderPosts();

  // Revenir vers les nouvelles publications
  if (postsList) {
    postsList.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }
}

// BOUTON PUBLIER
if (createPostBtn) {
  createPostBtn.addEventListener("click", createPost);
}

// PUBLIER AVEC LA TOUCHE ENTRÉE
if (postInput) {
  postInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      createPost();
    }
  });
}


// INTERACTIONS ET COMMENTAIRES

let activePostId = null;

// Récupération des éléments
const commentsModal = document.getElementById("commentsModal");
const commentsList = document.getElementById("commentsList");
const commentInput = document.getElementById("commentInput");
const sendCommentBtn = document.getElementById("sendCommentBtn");
const closeCommentsBtn = document.getElementById("closeCommentsBtn");

// Afficher les commentaires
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

// Ouvrir la fenêtre
function openComments(postId) {
  activePostId = postId;

  if (commentsModal) {
    commentsModal.classList.add("active");
  }

  renderComments();

  if (commentInput) {
    commentInput.focus();
  }
}

// Fermer la fenêtre
function closeComments() {
  if (commentsModal) {
    commentsModal.classList.remove("active");
  }

  activePostId = null;

  if (commentInput) {
    commentInput.value = "";
  }
}

// Publier un commentaire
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
    name: "Vous",
    text: text
  });

  post.comments = post.commentsList.length;

  commentInput.value = "";

  renderComments();
  renderPosts();
}

// Bouton envoyer
if (sendCommentBtn) {
  sendCommentBtn.addEventListener("click", sendComment);
}

// Touche Entrée
if (commentInput) {
  commentInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      sendComment();
    }
  });
}

// Bouton fermer
if (closeCommentsBtn) {
  closeCommentsBtn.addEventListener("click", closeComments);
}

// Fermer en touchant l'arrière-plan
if (commentsModal) {
  commentsModal.addEventListener("click", event => {
    if (event.target === commentsModal) {
      closeComments();
    }
  });
}

// Likes, commentaires et partages
if (postsList) {
  postsList.addEventListener("click", event => {

    const target = event.target;
    if (!(target instanceof Element)) return;

    const likeButton = target.closest("[data-like]");
    const commentButton = target.closest("[data-comment]");
    const shareButton = target.closest("[data-share]");

    // J'AIME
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

    // COMMENTAIRES
    if (commentButton) {
      openComments(Number(commentButton.dataset.comment));
    }

    // PARTAGER
    if (shareButton) {
      const post = posts.find(
        item => item.id === Number(shareButton.dataset.share)
      );

      if (!post) return;

      const shareText = post.text || "Découvrez cette publication sur DreamLife.";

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
  });
}


// NAVIGATION
document.querySelectorAll(".nav-item").forEach(button => {

  button.addEventListener("click", () => {

    document.querySelectorAll(".nav-item").forEach(item => {
      item.classList.remove("active");
    });

    button.classList.add("active");

    const page = button.dataset.page;

    if (page === "home") {
      document.getElementById("feedSection")?.scrollIntoView({
        behavior: "smooth"
      });

    } else if (page === "friends") {
      alert("L'espace Amis sera développé prochainement.");

    } else if (page === "notifications") {
      alert("Les notifications seront développées prochainement.");

    } else if (page === "profile") {
      alert("Votre profil sera développé prochainement.");
    }
  });
});

// BOUTON DE CRÉATION
document.getElementById("createBtn")?.addEventListener("click", () => {
  postInput?.focus();

  document.querySelector(".composer")?.scrollIntoView({
    behavior: "smooth"
  });
});

// RECHERCHE
document.getElementById("searchBtn")?.addEventListener("click", () => {
  alert("La recherche DreamLife sera développée prochainement.");
});

// NOTIFICATIONS
document.getElementById("notificationBtn")?.addEventListener("click", () => {
  alert("Vous n'avez pas encore de notifications.");
});

// INITIALISATION
renderStories();
renderPosts();