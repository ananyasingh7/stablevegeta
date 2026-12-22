'use client'

import { useEffect, useState } from 'react'
import { FiArrowUpRight, FiMaximize2, FiX } from 'react-icons/fi'
import './project-list.css'

const projects = [
  {
    name: 'llm poker lab',
    tag: 'rust · rl / lora',
    summary: 'a research lab built in rust to test how language models play six-handed no-limit texas hold’em and whether they improve with experience.',
    training: 'we’re fine-tuning a local model, inkling 2 mini, with lora adapters trained on synthetic river decisions. the drills teach hand reading and when to bluff.',
    repo: 'https://github.com/ananyasingh7/poker',
    trainingReport: '/blob/main/results/16-inkling-session-002/report.md',
    preview: { src: '/projects/poker-table.png', width: 1449, height: 834, alt: 'poker spectator table showing a live hand and session statistics' },
    showcase: { label: 'read the findings', path: '/blob/main/docs/results.md' },
  },
  {
    name: 'whoop 5.0 hardware explorer',
    tag: 'hardware · 3d / signals',
    repo: 'https://github.com/ananyasingh7/whoop-re',
    summary: 'i studied my own whoop strap to see how it senses a heartbeat or a double tap. explore the 3d assembly and follow simulated signals from the sensors to the processor.',
    preview: { src: '/projects/whoop.png', width: 2424, height: 1327, alt: 'whoop 5.0 schematic showing the double-tap signal and two acceleration peaks' },
    showcase: { label: 'open the explorer', href: '/projects/whoop/index.html' },
  },
  {
    name: 'swarms',
    tag: 'agents · orchestration',
    summary: 'a 24/7 swarm of coding agents across claude, codex, grok, opencode, and more. a chief of staff assigns each task to the cheapest capable model and moves work to another harness when quota runs out.',
    repo: 'https://github.com/ananyasingh7/swarms',
    preview: { src: '/projects/swarms-dashboard.png', width: 1572, height: 1330, alt: 'swarms dashboard showing a project board with tasks, team, goal, and the chief of staff' },
    showcase: { label: 'read the guide', path: '/blob/main/README.md' },
  },
  {
    name: 'turboquant mlx',
    tag: 'apple silicon · kv cache',
    summary: 'an implementation of qjl, polarquant, and turboquant for compressing language model kv caches on apple silicon.',
    repo: 'https://github.com/ananyasingh7/turboquant-mlx-',
    showcase: { label: 'see the benchmarks', path: '#benchmark-runs' },
  },
  {
    name: 'polymarket menu bar',
    tag: 'macos · markets',
    summary: 'a read-only macos menu bar app for searching polymarket and viewing live prices, charts, and order books.',
    repo: 'https://github.com/ananyasingh7/PolymarketMenuBar',
    preview: { src: '/projects/polymarket-menu-bar.png', width: 910, height: 674, alt: 'polymarket menu bar app with market search, a price chart, and an order book' },
  },
  {
    name: 'halaai',
    tag: 'apple silicon · local llm',
    summary: 'a local language model server for apple silicon. it keeps a model loaded so multiple apps can share it for chat and streaming.',
    repo: 'https://github.com/ananyasingh7/HalaAI',
    showcase: { label: 'see the architecture', path: '#architecture' },
  },
  {
    name: 'prediction market tracker',
    tag: 'python · cli',
    summary: 'a python command line dashboard for surfacing large polymarket trades by market, time, and trade size.',
    repo: 'https://github.com/ananyasingh7/prediction-market-tracker',
    showcase: { label: 'see the tracker code', path: '/blob/main/main.py' },
  },
  {
    name: 'poker hand analyzer',
    tag: 'ml · notebook',
    summary: 'a machine learning project that explores the uci poker hand dataset and models how to classify hands.',
    repo: 'https://github.com/ananyasingh7/poker-hand-analyzer',
    showcase: { label: 'open the notebook', path: '/blob/main/notebooks/explore_data.ipynb' },
  },
]

function ProjectActions({ project, variant = 'links' }) {
  const showcaseHref = project.showcase ? (project.showcase.href ?? project.repo + project.showcase.path) : null
  const trainingHref = project.trainingReport ? project.repo + project.trainingReport : null

  if (variant === 'buttons') {
    return (
      <div className="p-actions">
        {showcaseHref && (
          <a className="p-btn-primary" href={showcaseHref} target="_blank" rel="noopener noreferrer">
            <span>{project.showcase.label}</span>
            <FiArrowUpRight aria-hidden="true" />
          </a>
        )}
        {project.repo && (
          <a
            className={showcaseHref ? 'p-btn-secondary' : 'p-btn-primary'}
            href={project.repo}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span>view repo</span>
            <FiArrowUpRight aria-hidden="true" />
          </a>
        )}
        {trainingHref && (
          <a className="p-link" href={trainingHref} target="_blank" rel="noopener noreferrer">
            <span>read the fine-tuning report</span>
            <FiArrowUpRight aria-hidden="true" />
          </a>
        )}
      </div>
    )
  }

  return (
    <div className="p-actions">
      {showcaseHref && (
        <a className="p-link" href={showcaseHref} target="_blank" rel="noopener noreferrer">
          <span>{project.showcase.label}</span>
          <FiArrowUpRight aria-hidden="true" />
        </a>
      )}
      {project.repo && (
        <a className={showcaseHref ? 'p-link p-link-muted' : 'p-link'} href={project.repo} target="_blank" rel="noopener noreferrer">
          <span>view repo</span>
          <FiArrowUpRight aria-hidden="true" />
        </a>
      )}
      {trainingHref && (
        <a className="p-link p-link-muted" href={trainingHref} target="_blank" rel="noopener noreferrer">
          <span>fine-tuning report</span>
          <FiArrowUpRight aria-hidden="true" />
        </a>
      )}
    </div>
  )
}

function PreviewImage({ project, className = '', onOpen }) {
  if (!project.preview) return null
  return (
    <button
      type="button"
      className={`p-media-btn ${className}`}
      onClick={() => onOpen(project)}
      aria-label={`Inspect screenshot of ${project.name}`}
    >
      <img
        src={project.preview.src}
        alt={project.preview.alt}
        width={project.preview.width}
        height={project.preview.height}
      />
      <span className="p-media-zoom" aria-hidden="true">
        <FiMaximize2 size={11} />
        <span>expand</span>
      </span>
    </button>
  )
}

export default function ProjectList() {
  const [lightboxProject, setLightboxProject] = useState(null)

  const lead = projects[0]
  const visualTrio = projects.filter((p, i) => i > 0 && p.preview)
  const compact = projects.filter(p => !p.preview)

  useEffect(() => {
    if (!lightboxProject) return
    function onKeyDown(e) {
      if (e.key === 'Escape') setLightboxProject(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lightboxProject])

  return (
    <div className="projects-showcase">
      <article className="editorial-lead">
        <PreviewImage project={lead} className="editorial-lead-media" onOpen={setLightboxProject} />
        <div className="editorial-lead-content">
          <span className="p-tag">{lead.tag}</span>
          <h2 className="editorial-lead-title">{lead.name}</h2>
          <div className="editorial-lead-copy">
            <p>{lead.summary}</p>
            {lead.training && <p>{lead.training}</p>}
          </div>
          <ProjectActions project={lead} variant="buttons" />
        </div>
      </article>

      <div className="editorial-trio">
        {visualTrio.map(project => (
          <article key={project.name} className="editorial-card">
            <PreviewImage project={project} className="editorial-card-media" onOpen={setLightboxProject} />
            <div className="editorial-card-body">
              <span className="p-tag">{project.tag}</span>
              <h3 className="editorial-card-title">{project.name}</h3>
              <div className="editorial-card-text">
                <p>{project.summary}</p>
              </div>
              <div className="editorial-card-footer">
                <ProjectActions project={project} />
              </div>
            </div>
          </article>
        ))}
      </div>

      <div className="editorial-compact-grid">
        {compact.map(project => (
          <article key={project.name} className="editorial-compact-card">
            <div className="editorial-compact-header">
              <h3 className="editorial-card-title">{project.name}</h3>
              <span className="p-tag">{project.tag}</span>
            </div>
            <p>{project.summary}</p>
            <div className="editorial-compact-footer">
              <ProjectActions project={project} />
            </div>
          </article>
        ))}
      </div>

      {lightboxProject?.preview && (
        <div
          className="p-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={lightboxProject.name}
          onClick={() => setLightboxProject(null)}
        >
          <div className="p-lightbox-dialog" onClick={e => e.stopPropagation()}>
            <div className="p-lightbox-bar">
              <span>{lightboxProject.name}</span>
              <div className="p-lightbox-actions">
                <a
                  className="p-link"
                  href={lightboxProject.preview.src}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span>open raw image</span>
                  <FiArrowUpRight aria-hidden="true" />
                </a>
                <button
                  type="button"
                  className="p-lightbox-close"
                  aria-label="Close preview"
                  onClick={() => setLightboxProject(null)}
                >
                  <FiX size={16} />
                </button>
              </div>
            </div>
            <img
              className="p-lightbox-img"
              src={lightboxProject.preview.src}
              alt={lightboxProject.preview.alt}
            />
          </div>
        </div>
      )}
    </div>
  )
}
