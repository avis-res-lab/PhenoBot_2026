FROM osrf/ros:jazzy-desktop-full

ENV DEBIAN_FRONTEND=noninteractive
SHELL ["/bin/bash", "-c"]

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    cmake \
    git \
    gnome-terminal \
    libgl1-mesa-dri \
    libglx-mesa0 \
    libx11-6 \
    libxext6 \
    libxrender1 \
    mesa-utils \
    python3-colcon-common-extensions \
    python3-flask \
    python3-rosdep \
    python3-vcstool \
 && rm -rf /var/lib/apt/lists/*

RUN echo "source /opt/ros/jazzy/setup.bash" >> /etc/bash.bashrc \
 && printf '\nif [ -f "$PWD/install/setup.bash" ]; then\n  source "$PWD/install/setup.bash"\nfi\n' >> /etc/bash.bashrc

ARG USERNAME=vscode
ARG USER_UID=1000
ARG USER_GID=1000

RUN if getent passwd ${USER_UID} >/dev/null; then \
            existing_user="$(getent passwd ${USER_UID} | cut -d: -f1)"; \
            if [ "${existing_user}" != "${USERNAME}" ]; then usermod -l ${USERNAME} -d /home/${USERNAME} -m "${existing_user}"; fi; \
        else \
            if ! getent group ${USER_GID} >/dev/null; then groupadd --gid ${USER_GID} ${USERNAME}; fi; \
            useradd --uid ${USER_UID} --gid ${USER_GID} -m -s /bin/bash ${USERNAME}; \
        fi \
 && apt-get update \
 && apt-get install -y --no-install-recommends sudo \
 && echo "${USERNAME} ALL=(root) NOPASSWD:ALL" > /etc/sudoers.d/${USERNAME} \
 && chmod 0440 /etc/sudoers.d/${USERNAME} \
 && rm -rf /var/lib/apt/lists/*

# Match the host input device GID; reuse an existing group if it owns that GID.
ARG INPUT_GID=107
RUN (getent group "${INPUT_GID}" >/dev/null \
     || groupadd --gid "${INPUT_GID}" host-input) \
 && usermod --append --groups "${INPUT_GID}" "${USERNAME}"

USER ${USERNAME}
