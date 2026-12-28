// =================================
// DREAMLIFE - APPLICATION PRINCIPALE
// =================================

const stories = [
  { name: "Votre story", initials: "JD", color: "#3478ff", own: true },
  { name: "Sarah", initials: "SA", color: "#8055ff" },
  { name: "Kevin", initials: "KE", color: "#e85d9e" },
  { name: "Mariam", initials: "MA", color: "#18a999" },
  { name: "David", initials: "DA", color: "#e69b35" }
];

let posts = [
  {
    id: 1,
    name: "Sarah Johnson",
    initials: "SA",
    time: "Il y a 15 min",
    text: "Profiter des petits moments de bonheur. ✨💙",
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
    likes: 42,
    liked: false,
    comments: 8
  }
];

const storiesList = document.getElementById("storiesList");
const postsList = document.getElementById("postsList");
const postInput = document.getElementById("postInput");
const createPostBtn = document.getElementById("createPostBtn");

function renderStories() {
  storiesList.innerHTML = stories.map(story => `
    <div class="story-item">
      <div class="story-avatar" style="background:${story.color}">
        ${story.initials}
        ${story.own ? '<span class="story-plus">+</span>' : ''}
      </div>
      <span>${story.name}</span>
    </div>
  `).join("");
}

function renderPosts() {
  postsList.innerHTML = posts.map(post => `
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
        <img
          src="${post.image}"
          alt="Photo publiée"
          class="post-image"
        >
      ` : ""}

      <div class="post-stats">
        <span>💜 ${post.likes} J'aime</span>
        <span>${post.comments} commentaires</span>
      </div>

      <div class="post-actions">
        <button class="${post.liked ? "liked" : ""}" data-like="${post.id}">
          ${post.liked ? "💜 J'aime" : "♡ J'aime"}
        </button>
        <button data-comment="${post.id}">▢ Commenter</button>
        <button data-share="${post.id}">↗ Partager</button>
      </div>
    </article>
  `).join("");
}
  postsList.innerHTML = posts.map(post => `
    <article class="post-card">
      <div class="post-header">
        <div class="post-avatar">${post.initials}</div>
        <div class="post-user">
          <strong>${post.name}</strong>
          <span>${post.time}</span>
        </div>
        <button class="more-btn" aria-label="Plus">•••</button>
      </div>

      <p class="post-text">${escapeHTML(post.text)}</p>

      <div class="post-stats">
        <span>💙 ${post.likes} J'aime</span>
        <span>${post.comments} commentaires</span>
      </div>

      <div class="post-actions">
        <button class="${post.liked ? "liked" : ""}" data-like="${post.id}">
          ${post.liked ? "💙 J'aime" : "♡ J'aime"}
        </button>
        <button data-comment="${post.id}">▢ Commenter</button>
        <button data-share="${post.id}">↗ Partager</button>
      </div>
    </article>
  `).join("");
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

function createPost() {
  const text = postInput.value.trim();
  const photoInput = document.getElementById("photoInput");
  const photoPreview = document.getElementById("photoPreview");
  const file = photoInput.files[0];

  if (!text && !file) {
    alert("Ajoute un texte ou une photo avant de publier.");
    return;
  }

  if (file && !file.type.startsWith("image/")) {
    alert("Choisis une image valide.");
    return;
  }

  const imageURL = file ? URL.createObjectURL(file) : null;

  posts.unshift({
    id: Date.now(),
    name: "Vous",
    initials: "JD",
    time: "À l'instant",
    text,
    image: imageURL,
    likes: 0,
    liked: false,
    comments: 0
  });

  postInput.value = "";
  photoInput.value = "";
  photoPreview.innerHTML = "";

  renderPosts();
}
  const text = postInput.value.trim();

  if (!text) {
    alert("Écris quelque chose avant de publier.");
    return;
  }

  posts.unshift({
    id: Date.now(),
    name: "Vous",
    initials: "JD",
    time: "À l'instant",
    text,
    likes: 0,
    liked: false,
    comments: 0
  });

  postInput.value = "";
  renderPosts();
}

createPostBtn.addEventListener("click", createPost);const photoInput = document.getElementById("photoInput");
const photoPreview = document.getElementById("photoPreview");

photoInput.addEventListener("change", () => {
  const file = photoInput.files[0];

  if (!file) return;

  if (!file.type.startsWith("image/")) {
    alert("Choisis une image valide.");
    photoInput.value = "";
    return;
  }

  photoPreview.innerHTML = `
    <img
      src="${URL.createObjectURL(file)}"
      alt="Aperçu de la photo"
      style="width:100%; max-height:250px; object-fit:cover; border-radius:14px;"
    >
  `;
});

postInput.addEventListener("keydown", event => {
  if (event.key === "Enter") createPost();
});

postsList.addEventListener("click", event => {
  const likeButton = event.target.closest("[data-like]");
  const commentButton = event.target.closest("[data-comment]");
  const shareButton = event.target.closest("[data-share]");

  if (likeButton) {
    const post = posts.find(item => item.id === Number(likeButton.dataset.like));
    if (post) {
      post.liked = !post.liked;
      post.likes += post.liked ? 1 : -1;
      renderPosts();
    }
  }

  if (commentButton) {
    alert("La fonction commentaires sera développée dans une prochaine étape.");
  }

  if (shareButton) {
    const post = posts.find(item => item.id === Number(shareButton.dataset.share));
    if (post && navigator.share) {
      navigator.share({
        title: "DreamLife",
        text: post.text
      }).catch(() => {});
    } else if (post && navigator.clipboard) {
      navigator.clipboard.writeText(post.text)
        .then(() => alert("Publication copiée !"))
        .catch(() => alert("Impossible de copier cette publication."));
    }
  }
});

// Navigation
document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach(item => {
      item.classList.remove("active");
    });

    button.classList.add("active");

    const page = button.dataset.page;

    if (page === "home") {
      document.getElementById("feedSection").scrollIntoView({ behavior: "smooth" });
    } else if (page === "friends") {
      alert("L'espace Amis sera développé prochainement.");
    } else if (page === "notifications") {
      alert("Les notifications seront développées prochainement.");
    } else if (page === "profile") {
      alert("Votre profil sera développé prochainement.");
    }
  });
});

// Boutons de création et d'interface
document.getElementById("createBtn").addEventListener("click", () => {
  postInput.focus();
  document.querySelector(".composer").scrollIntoView({ behavior: "smooth" });
});

document.getElementById("searchBtn").addEventListener("click", () => {
  alert("La recherche DreamLife sera développée prochainement.");
});

document.getElementById("notificationBtn").addEventListener("click", () => {
  alert("Vous n'avez pas encore de notifications.");
});

// Initialisation
renderStories();
renderPosts();